#include "codex/CodexRunner.h"

#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QJsonDocument>
#include <QJsonObject>
#include <QJsonParseError>
#include <QProcessEnvironment>
#include <QSettings>
#include <QStandardPaths>
#include <QUuid>

namespace {

bool pathExists(const QString& path) {
  return !path.isEmpty() && QFileInfo::exists(path);
}

QString hostBeside(const QString& codexBin) {
  return QDir(QFileInfo(codexBin).absolutePath())
      .filePath(QStringLiteral("codex-code-mode-host.exe"));
}

bool hasCodeModeHost(const QString& codexBin) {
  return pathExists(hostBeside(codexBin));
}

QString discoverAppxCodex() {
  QProcess ps;
  ps.setProgram(QStringLiteral("powershell.exe"));
  ps.setArguments(
      {QStringLiteral("-NoProfile"), QStringLiteral("-Command"),
       QStringLiteral(
           "(Get-AppxPackage -Name 'OpenAI.Codex' | Sort-Object Version "
           "-Descending | Select-Object -First 1).InstallLocation")});
  ps.start();
  if (!ps.waitForFinished(15000)) {
    ps.kill();
    return {};
  }
  const QString install =
      QString::fromUtf8(ps.readAllStandardOutput()).trimmed().remove('"');
  if (install.isEmpty()) {
    return {};
  }
  const QString bin =
      QDir(install).filePath(QStringLiteral("app/resources/codex.exe"));
  if (pathExists(bin) && hasCodeModeHost(bin)) {
    return QDir::toNativeSeparators(bin);
  }
  return {};
}

bool isNoise(const QString& message) {
  const QString m = message.toLower();
  return m.contains(QStringLiteral("code mode is unavailable")) ||
         m.contains(QStringLiteral("codex-code-mode-host")) ||
         m.contains(QStringLiteral("mcp client for")) ||
         m.contains(QStringLiteral("reconnecting")) ||
         m.contains(QStringLiteral("falling back from websockets")) ||
         m.contains(QStringLiteral("request timed out")) ||
         m.contains(QStringLiteral("failed to refresh available models")) ||
         m.contains(QStringLiteral("rmcp::transport")) ||
         m.contains(QStringLiteral("responses_websocket")) ||
         m.contains(QStringLiteral("reading additional input from stdin")) ||
         m.contains(QStringLiteral("unexpectedserverresponse")) ||
         m.contains(QStringLiteral("transport channel closed")) ||
         m.contains(QStringLiteral("<!doctype html>"));
}

bool envTruthy(const QString& key, bool defaultValue) {
  const QString v =
      qEnvironmentVariable(key.toUtf8().constData()).trimmed().toLower();
  if (v.isEmpty()) {
    return defaultValue;
  }
  return !(v == QStringLiteral("0") || v == QStringLiteral("false") ||
           v == QStringLiteral("no") || v == QStringLiteral("off"));
}

QString normalizeProxyUrl(QString raw) {
  raw = raw.trimmed();
  if (raw.isEmpty()) {
    return {};
  }
  if (raw.startsWith(QStringLiteral("http://"), Qt::CaseInsensitive) ||
      raw.startsWith(QStringLiteral("https://"), Qt::CaseInsensitive) ||
      raw.startsWith(QStringLiteral("socks"), Qt::CaseInsensitive)) {
    return raw;
  }
  return QStringLiteral("http://%1").arg(raw);
}

// Parse IE/WinINET ProxyServer forms like:
//   127.0.0.1:7890
//   http=127.0.0.1:7890;https=127.0.0.1:7890
QString parseWindowsProxyServer(const QString& proxyServer) {
  const QString trimmed = proxyServer.trimmed();
  if (trimmed.isEmpty()) {
    return {};
  }
  if (!trimmed.contains(QLatin1Char('='))) {
    return normalizeProxyUrl(trimmed);
  }
  QString https;
  QString http;
  QString first;
  for (const QString& part : trimmed.split(QLatin1Char(';'), Qt::SkipEmptyParts)) {
    const int eq = part.indexOf(QLatin1Char('='));
    if (eq <= 0) {
      continue;
    }
    const QString scheme = part.left(eq).trimmed().toLower();
    const QString host = part.mid(eq + 1).trimmed();
    if (host.isEmpty()) {
      continue;
    }
    if (first.isEmpty()) {
      first = host;
    }
    if (scheme == QStringLiteral("https")) {
      https = host;
    } else if (scheme == QStringLiteral("http")) {
      http = host;
    }
  }
  if (!https.isEmpty()) {
    return normalizeProxyUrl(https);
  }
  if (!http.isEmpty()) {
    return normalizeProxyUrl(http);
  }
  return normalizeProxyUrl(first);
}

QString discoverSystemProxyUrl() {
  const QString fromEnv = normalizeProxyUrl(
      qEnvironmentVariable("AGENT_HTTPS_PROXY").trimmed().isEmpty()
          ? (qEnvironmentVariable("HTTPS_PROXY").trimmed().isEmpty()
                 ? qEnvironmentVariable("HTTP_PROXY").trimmed()
                 : qEnvironmentVariable("HTTPS_PROXY").trimmed())
          : qEnvironmentVariable("AGENT_HTTPS_PROXY").trimmed());
  if (!fromEnv.isEmpty()) {
    return fromEnv;
  }

#ifdef Q_OS_WIN
  QSettings ie(
      QStringLiteral(
          "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\"
          "Internet Settings"),
      QSettings::NativeFormat);
  if (ie.value(QStringLiteral("ProxyEnable")).toInt() == 1) {
    const QString url =
        parseWindowsProxyServer(ie.value(QStringLiteral("ProxyServer")).toString());
    if (!url.isEmpty()) {
      return url;
    }
  }
#endif
  return {};
}

void applyProxyEnv(QProcessEnvironment* env, const QString& proxyUrl) {
  if (!env || proxyUrl.isEmpty()) {
    return;
  }
  auto setIfEmpty = [&](const char* key) {
    const QString k = QString::fromUtf8(key);
    if (env->value(k).trimmed().isEmpty()) {
      env->insert(k, proxyUrl);
    }
  };
  setIfEmpty("HTTP_PROXY");
  setIfEmpty("HTTPS_PROXY");
  setIfEmpty("ALL_PROXY");
  setIfEmpty("http_proxy");
  setIfEmpty("https_proxy");
  setIfEmpty("all_proxy");
}

void appendHttpsOnlyProvider(QStringList* args) {
  // Skip WebSocket retries (common behind Windows system proxy without
  // HTTPS_PROXY). Custom provider is required — built-in openai cannot be
  // overridden. ChatGPT auth uses the Codex backend URL.
  const QString baseUrl =
      qEnvironmentVariable("AGENT_CODEX_BASE_URL").trimmed().isEmpty()
          ? QStringLiteral("https://chatgpt.com/backend-api/codex")
          : qEnvironmentVariable("AGENT_CODEX_BASE_URL").trimmed();

  *args << QStringLiteral("-c") << QStringLiteral("model_provider=\"openai_https\"");
  *args << QStringLiteral("-c")
        << QStringLiteral("model_providers.openai_https.name=\"OpenAI HTTPS only\"");
  *args << QStringLiteral("-c")
        << QStringLiteral("model_providers.openai_https.base_url=\"%1\"").arg(baseUrl);
  *args << QStringLiteral("-c")
        << QStringLiteral("model_providers.openai_https.wire_api=\"responses\"");
  *args << QStringLiteral("-c")
        << QStringLiteral("model_providers.openai_https.requires_openai_auth=true");
  *args << QStringLiteral("-c")
        << QStringLiteral("model_providers.openai_https.supports_websockets=false");
}

}  // namespace

CodexRunner::CodexRunner(QObject* parent) : QObject(parent) {
  connect(&process_, &QProcess::readyReadStandardOutput, this,
          &CodexRunner::onReadyRead);
  connect(&process_, &QProcess::readyReadStandardError, this,
          &CodexRunner::onReadyRead);
  connect(&process_,
          QOverload<int, QProcess::ExitStatus>::of(&QProcess::finished), this,
          &CodexRunner::onFinished);
}

void CodexRunner::setCodexBinHint(const QString& bin) { binHint_ = bin.trimmed(); }

void CodexRunner::setModel(const QString& model) { model_ = model.trimmed(); }

void CodexRunner::setCliConfig(const CliConfig& config) {
  cli_ = config;
  if (!cli_.model.isEmpty()) {
    model_ = cli_.model;
  }
}

QString CodexRunner::resolvedBin() const { return resolveBin(); }

bool CodexRunner::isRunning() const {
  return process_.state() != QProcess::NotRunning;
}

QString CodexRunner::resolveBin() const {
  const QString force =
      qEnvironmentVariable("AGENT_FORCE_CODEX_BIN").trimmed();
  const bool forceBin = force == QStringLiteral("1");

  auto tryBin = [&](const QString& candidate) -> QString {
    if (!pathExists(candidate)) {
      return {};
    }
    if (forceBin || hasCodeModeHost(candidate)) {
      return QDir::toNativeSeparators(candidate);
    }
    return {};
  };

  if (QString found = tryBin(binHint_); !found.isEmpty()) {
    return found;
  }
  if (QString found = tryBin(qEnvironmentVariable("CODEX_APP_BIN").trimmed());
      !found.isEmpty()) {
    return found;
  }
  if (QString found = tryBin(discoverAppxCodex()); !found.isEmpty()) {
    return found;
  }
  const QString fromPath =
      QStandardPaths::findExecutable(QStringLiteral("codex"));
  if (QString found = tryBin(fromPath); !found.isEmpty()) {
    return found;
  }
  if (pathExists(binHint_)) {
    return QDir::toNativeSeparators(binHint_);
  }
  return fromPath;
}

void CodexRunner::run(const QString& runId, const QString& prompt,
                      const QString& cwd) {
  if (isRunning()) {
    emit finished(runId, false, {}, QStringLiteral("codex already running"));
    return;
  }

  currentRunId_ = runId;
  finalText_.clear();
  lastError_.clear();
  stdoutBuffer_.clear();

  const QString bin = resolveBin();
  if (bin.isEmpty()) {
    emit finished(runId, false, {},
                  QStringLiteral("codex binary not found"));
    return;
  }

  QDir().mkpath(cwd);
  const QString outFile = QDir(cwd).filePath(
      QStringLiteral("last-message-%1.txt")
          .arg(QUuid::createUuid().toString(QUuid::WithoutBraces)));
  outputLastMessagePath_ = outFile;

  // Platform-synced CLI config overrides local env defaults.
  QString proxyUrl = cli_.httpsProxy.trimmed();
  if (proxyUrl.isEmpty()) {
    proxyUrl = discoverSystemProxyUrl();
  }
  const bool forceHttps = cli_.forceHttps;
  const QString sandboxMode = cli_.sandboxMode.trimmed().isEmpty()
                                  ? QStringLiteral("bypass")
                                  : cli_.sandboxMode.trimmed();
  const bool bypassSandbox = sandboxMode == QStringLiteral("bypass") ||
                             sandboxMode == QStringLiteral("yolo");
  const bool approveForMe = sandboxMode == QStringLiteral("approve-for-me");
  const QString model =
      !cli_.model.trimmed().isEmpty() ? cli_.model.trimmed() : model_;

  QStringList args;
  args << QStringLiteral("exec") << QStringLiteral("--json")
       << QStringLiteral("--color") << QStringLiteral("never");
  if (cli_.skipGitRepoCheck) {
    args << QStringLiteral("--skip-git-repo-check");
  }
  if (cli_.ephemeral) {
    args << QStringLiteral("--ephemeral");
  }
  if (cli_.ignoreUserConfig) {
    args << QStringLiteral("--ignore-user-config");
  } else {
    // Dead local MCP (excalimate :3001) otherwise spams 404; clear it.
    args << QStringLiteral("-c") << QStringLiteral("mcp_servers.excalimate={}");
  }
  if (bypassSandbox) {
    args << QStringLiteral("--dangerously-bypass-approvals-and-sandbox");
  } else if (approveForMe) {
    // Mutually exclusive with --sandbox; implies workspace-write + auto approve.
    args << QStringLiteral("--approve-for-me");
  } else {
    args << QStringLiteral("-s") << sandboxMode;
    if (cli_.approvalPolicy == QStringLiteral("never") ||
        cli_.approvalPolicy == QStringLiteral("on-request")) {
      args << QStringLiteral("-c")
           << QStringLiteral("approval_policy=\"%1\"").arg(cli_.approvalPolicy);
    }
  }
  // Official web_search / --search
  if (cli_.webSearch == QStringLiteral("live")) {
    args << QStringLiteral("-c") << QStringLiteral("web_search=\"live\"");
  } else if (cli_.webSearch == QStringLiteral("cached") ||
             cli_.webSearch == QStringLiteral("indexed") ||
             cli_.webSearch == QStringLiteral("disabled")) {
    args << QStringLiteral("-c")
         << QStringLiteral("web_search=\"%1\"").arg(cli_.webSearch);
  }
  args << QStringLiteral("-C") << cwd << QStringLiteral("-o") << outFile;
  if (forceHttps) {
    appendHttpsOnlyProvider(&args);
  }
  if (!model.isEmpty()) {
    args << QStringLiteral("-m") << model;
  }
  args << prompt;

  QStringList startHints;
  if (!model.isEmpty()) {
    startHints << QStringLiteral("model=%1").arg(model);
  }
  if (forceHttps) {
    startHints << QStringLiteral("transport=https");
  }
  if (!proxyUrl.isEmpty()) {
    startHints << QStringLiteral("proxy=%1").arg(proxyUrl);
  }
  if (!cli_.webSearch.isEmpty()) {
    startHints << QStringLiteral("web_search=%1").arg(cli_.webSearch);
  }
  startHints << QStringLiteral("sandbox=%1").arg(sandboxMode);
  emit progress(runId,
                QStringLiteral("codex start bin=%1%2")
                    .arg(bin, startHints.isEmpty()
                                  ? QString()
                                  : QStringLiteral(" ") + startHints.join(QLatin1Char(' '))));

  QProcessEnvironment env = QProcessEnvironment::systemEnvironment();
  applyProxyEnv(&env, proxyUrl);

  process_.setProgram(bin);
  process_.setArguments(args);
  process_.setWorkingDirectory(cwd);
  process_.setProcessEnvironment(env);
  process_.setProcessChannelMode(QProcess::MergedChannels);
  // QProcess default stdin is a pipe; Codex then prints "Reading additional
  // input from stdin..." and may append an empty <stdin> block. Inherit the
  // GUI process stdin instead (not a pipe).
  process_.setInputChannelMode(QProcess::ForwardedInputChannel);
  process_.start();
  if (!process_.waitForStarted(10000)) {
    emit finished(runId, false, {},
                  QStringLiteral("failed to start codex: %1")
                      .arg(process_.errorString()));
    currentRunId_.clear();
  }
}

void CodexRunner::cancel() {
  if (isRunning()) {
    process_.kill();
  }
}

void CodexRunner::onReadyRead() {
  stdoutBuffer_.append(process_.readAll());
  while (true) {
    const int idx = stdoutBuffer_.indexOf('\n');
    if (idx < 0) {
      break;
    }
    const QByteArray line = stdoutBuffer_.left(idx).trimmed();
    stdoutBuffer_.remove(0, idx + 1);
    if (!line.isEmpty()) {
      handleJsonLine(line);
    }
  }
}

void CodexRunner::handleJsonLine(const QByteArray& line) {
  QJsonParseError err;
  const QJsonDocument doc = QJsonDocument::fromJson(line, &err);
  if (err.error != QJsonParseError::NoError || !doc.isObject()) {
    const QString text = QString::fromUtf8(line.left(240));
    if (isNoise(text)) {
      return;
    }
    emit progress(currentRunId_, text);
    return;
  }
  const QJsonObject obj = doc.object();
  const QString type = obj.value(QStringLiteral("type")).toString();

  if (type == QStringLiteral("item.completed")) {
    const QJsonObject item = obj.value(QStringLiteral("item")).toObject();
    const QString itemType = item.value(QStringLiteral("type")).toString();
    if (itemType == QStringLiteral("agent_message")) {
      finalText_ = item.value(QStringLiteral("text")).toString();
      emit progress(currentRunId_,
                    QStringLiteral("agent_message: %1")
                        .arg(finalText_.left(160)));
    } else if (itemType == QStringLiteral("error")) {
      const QString message = item.value(QStringLiteral("message")).toString();
      if (isNoise(message)) {
        return;
      }
      lastError_ = message;
      emit progress(currentRunId_,
                    QStringLiteral("item.error: %1").arg(message));
    } else {
      emit progress(currentRunId_,
                    QStringLiteral("item.completed: %1").arg(itemType));
    }
    return;
  }

  if (type == QStringLiteral("turn.completed")) {
    emit progress(currentRunId_, QStringLiteral("turn.completed"));
    return;
  }
  if (type == QStringLiteral("turn.failed")) {
    const QString message =
        obj.value(QStringLiteral("error")).toObject().value(QStringLiteral("message")).toString();
    lastError_ = message;
    emit progress(currentRunId_,
                  QStringLiteral("turn.failed: %1").arg(message));
    return;
  }
  if (type == QStringLiteral("error")) {
    const QString message = obj.value(QStringLiteral("message")).toString();
    if (isNoise(message)) {
      return;
    }
    lastError_ = message;
    emit progress(currentRunId_, QStringLiteral("error: %1").arg(message));
    return;
  }

  emit progress(currentRunId_, QStringLiteral("event: %1").arg(type));
}

void CodexRunner::onFinished(int exitCode, QProcess::ExitStatus status) {
  const QString runId = currentRunId_;
  currentRunId_.clear();

  QString output = finalText_.trimmed();
  if (output.isEmpty() && QFile::exists(outputLastMessagePath_)) {
    QFile f(outputLastMessagePath_);
    if (f.open(QIODevice::ReadOnly | QIODevice::Text)) {
      output = QString::fromUtf8(f.readAll()).trimmed();
    }
  }

  if (!output.isEmpty()) {
    emit finished(runId, true, output, {});
    return;
  }

  QString error = lastError_;
  if (error.isEmpty()) {
    if (status == QProcess::CrashExit) {
      error = QStringLiteral("codex crashed");
    } else {
      error = QStringLiteral("Codex produced empty output (exit=%1)")
                  .arg(exitCode);
    }
  }
  emit finished(runId, false, {}, error);
}
