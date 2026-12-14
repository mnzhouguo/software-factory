#include "codex/CliConfig.h"

#include <QProcessEnvironment>

namespace {

bool envTruthy(const char* key, bool defaultValue) {
  const QByteArray raw = qgetenv(key);
  if (raw.isEmpty()) {
    return defaultValue;
  }
  const QString v = QString::fromUtf8(raw).trimmed().toLower();
  return !(v == QStringLiteral("0") || v == QStringLiteral("false") ||
           v == QStringLiteral("no") || v == QStringLiteral("off"));
}

QString pickSandboxFromEnv() {
  if (envTruthy("AGENT_CODEX_BYPASS_SANDBOX", true)) {
    return QStringLiteral("bypass");
  }
  if (envTruthy("AGENT_CODEX_APPROVE_FOR_ME", true)) {
    return QStringLiteral("approve-for-me");
  }
  const QString sandbox = QString::fromUtf8(qgetenv("AGENT_CODEX_SANDBOX")).trimmed();
  if (!sandbox.isEmpty()) {
    return sandbox;
  }
  return QStringLiteral("workspace-write");
}

}  // namespace

CliConfig CliConfig::fromEnvDefaults() {
  CliConfig c;
  c.sandboxMode = pickSandboxFromEnv();
  c.model = QString::fromUtf8(qgetenv("AGENT_CODEX_MODEL")).trimmed();
  c.forceHttps = envTruthy("AGENT_CODEX_FORCE_HTTPS", true);
  const QString web = QString::fromUtf8(qgetenv("AGENT_CODEX_WEB_SEARCH")).trimmed();
  c.webSearch = web.isEmpty() ? QStringLiteral("live") : web;
  c.skipGitRepoCheck = true;
  c.ephemeral = true;
  c.ignoreUserConfig = envTruthy("AGENT_CODEX_IGNORE_USER_CONFIG", false);
  QString proxy = QString::fromUtf8(qgetenv("AGENT_HTTPS_PROXY")).trimmed();
  if (proxy.isEmpty()) {
    proxy = QString::fromUtf8(qgetenv("HTTPS_PROXY")).trimmed();
  }
  if (proxy.isEmpty()) {
    proxy = QString::fromUtf8(qgetenv("HTTP_PROXY")).trimmed();
  }
  c.httpsProxy = proxy;
  c.approvalPolicy = QStringLiteral("never");
  return c;
}

CliConfig CliConfig::fromJson(const QJsonObject& obj, const CliConfig& fallback) {
  CliConfig c = fallback;
  if (obj.contains(QStringLiteral("sandboxMode"))) {
    c.sandboxMode = obj.value(QStringLiteral("sandboxMode")).toString(c.sandboxMode);
  }
  if (obj.contains(QStringLiteral("model"))) {
    const QString m = obj.value(QStringLiteral("model")).toString().trimmed();
    // Empty string from platform means "keep current / local default".
    if (!m.isEmpty()) {
      c.model = m;
    }
  }
  if (obj.contains(QStringLiteral("forceHttps"))) {
    c.forceHttps = obj.value(QStringLiteral("forceHttps")).toBool(c.forceHttps);
  }
  if (obj.contains(QStringLiteral("webSearch"))) {
    c.webSearch = obj.value(QStringLiteral("webSearch")).toString(c.webSearch);
  }
  if (obj.contains(QStringLiteral("skipGitRepoCheck"))) {
    c.skipGitRepoCheck =
        obj.value(QStringLiteral("skipGitRepoCheck")).toBool(c.skipGitRepoCheck);
  }
  if (obj.contains(QStringLiteral("ephemeral"))) {
    c.ephemeral = obj.value(QStringLiteral("ephemeral")).toBool(c.ephemeral);
  }
  if (obj.contains(QStringLiteral("ignoreUserConfig"))) {
    c.ignoreUserConfig =
        obj.value(QStringLiteral("ignoreUserConfig")).toBool(c.ignoreUserConfig);
  }
  if (obj.contains(QStringLiteral("httpsProxy"))) {
    const QString p =
        obj.value(QStringLiteral("httpsProxy")).toString().trimmed();
    if (!p.isEmpty()) {
      c.httpsProxy = p;
    }
  }
  if (obj.contains(QStringLiteral("approvalPolicy"))) {
    c.approvalPolicy =
        obj.value(QStringLiteral("approvalPolicy")).toString(c.approvalPolicy);
  }
  return c;
}

QJsonObject CliConfig::toJson() const {
  return QJsonObject{
      {QStringLiteral("sandboxMode"), sandboxMode},
      {QStringLiteral("model"), model},
      {QStringLiteral("forceHttps"), forceHttps},
      {QStringLiteral("webSearch"), webSearch},
      {QStringLiteral("skipGitRepoCheck"), skipGitRepoCheck},
      {QStringLiteral("ephemeral"), ephemeral},
      {QStringLiteral("ignoreUserConfig"), ignoreUserConfig},
      {QStringLiteral("httpsProxy"), httpsProxy},
      {QStringLiteral("approvalPolicy"), approvalPolicy},
  };
}
