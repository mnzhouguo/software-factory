#include "app/WorkerController.h"

#include "codex/CliConfig.h"
#include "net/Protocol.h"

#include <QDateTime>
#include <QDir>
#include <QJsonArray>
#include <QJsonObject>

WorkerController::WorkerController(QObject* parent)
    : QObject(parent), settings_(Settings::load()) {
  startedAt_ = QDateTime::currentDateTimeUtc().toString(Qt::ISODate);

  connect(&tcp_, &TcpClient::connectedChanged, this,
          &WorkerController::onConnectedChanged);
  connect(&tcp_, &TcpClient::messageReceived, this,
          &WorkerController::onMessage);
  connect(&tcp_, &TcpClient::traffic, this, &WorkerController::traffic);
  connect(&tcp_, &TcpClient::socketError, this, [this](const QString& err) {
    lastError_ = err;
    emit statusMessage(err);
    emit stateChanged();
  });

  connect(&runner_, &CodexRunner::progress, this,
          &WorkerController::onCodexProgress);
  connect(&runner_, &CodexRunner::finished, this,
          &WorkerController::onCodexFinished);

  heartbeat_.setInterval(5000);
  connect(&heartbeat_, &QTimer::timeout, this,
          &WorkerController::sendHeartbeat);

  reconnect_.setInterval(3000);
  reconnect_.setSingleShot(true);
  connect(&reconnect_, &QTimer::timeout, this, [this]() {
    if (!connected_) {
      start();
    }
  });
}

void WorkerController::applySettings(const Settings& settings) {
  settings_ = settings;
  settings_.save();
  runner_.setCodexBinHint(settings_.codexBin);
  runner_.setModel(settings_.codexModel);
  emit stateChanged();
}

void WorkerController::start() {
  runner_.setCodexBinHint(settings_.codexBin);
  runner_.setModel(settings_.codexModel);
  emit statusMessage(
      QStringLiteral("connecting tcp://%1:%2 as %3")
          .arg(settings_.platformHost)
          .arg(settings_.platformPort)
          .arg(settings_.workerId));
  tcp_.connectToHost(settings_.platformHost,
                     static_cast<quint16>(settings_.platformPort));
}

void WorkerController::stop() {
  reconnect_.stop();
  heartbeat_.stop();
  runner_.cancel();
  tcp_.disconnectFromHost();
}

void WorkerController::onConnectedChanged(bool connected) {
  connected_ = connected;
  if (!connected) {
    registered_ = false;
    heartbeat_.stop();
    emit statusMessage(QStringLiteral("platform disconnected; retrying…"));
    reconnect_.start();
  } else {
    reconnect_.stop();
    sendRegister();
    heartbeat_.start();
  }
  emit stateChanged();
}

void WorkerController::sendRegister() {
  auto registration = Protocol::makeRegister(
      settings_.workerId, settings_.workerToken, settings_.workerName,
      {QStringLiteral("local"), QStringLiteral("codex"),
       QStringLiteral("cpp")});
  registration.insert(QStringLiteral("workDirectory"), settings_.workRoot);
  tcp_.send(registration);
}

void WorkerController::sendHeartbeat() {
  tcp_.send(Protocol::makeHeartbeat(settings_.workerId, busy_,
                                    busy_ ? 0 : 1));
}

void WorkerController::onMessage(const QJsonObject& msg) {
  const QString type = msg.value(QStringLiteral("type")).toString();
  if (type == QStringLiteral("register_ok")) {
    registered_ = true;
    lastError_.clear();
    emit statusMessage(
        QStringLiteral("registered ok: %1")
            .arg(msg.value(QStringLiteral("workerId")).toString()));
    emit stateChanged();
    return;
  }
  if (type == QStringLiteral("error")) {
    lastError_ = msg.value(QStringLiteral("message")).toString();
    emit statusMessage(lastError_);
    emit stateChanged();
    return;
  }
  if (type == QStringLiteral("cancel")) {
    const QString runId = msg.value(QStringLiteral("runId")).toString();
    emit statusMessage(
        QStringLiteral("cancel requested for %1 (best-effort)").arg(runId));
    if (busy_ && currentRunId_ == runId) {
      runner_.cancel();
    }
    return;
  }
  if (type == QStringLiteral("configure")) {
    handleConfigure(msg);
    return;
  }
  if (type == QStringLiteral("dispatch")) {
    handleDispatch(msg);
  }
}

void WorkerController::handleConfigure(const QJsonObject& msg) {
  const QString requestId = msg.value(QStringLiteral("requestId")).toString();
  const QJsonObject cfgObj = msg.value(QStringLiteral("config")).toObject();
  if (cfgObj.isEmpty()) {
    tcp_.send(Protocol::makeConfigureError(
        settings_.workerId, QStringLiteral("missing config object"),
        requestId));
    return;
  }
  const CliConfig next = CliConfig::fromJson(cfgObj, runner_.cliConfig());
  runner_.setCliConfig(next);
  if (!next.model.isEmpty()) {
    settings_.codexModel = next.model;
  }
  tcp_.send(
      Protocol::makeConfigureOk(settings_.workerId, next.toJson(), requestId));
  emit statusMessage(
      QStringLiteral("cli config applied: sandbox=%1 web_search=%2")
          .arg(next.sandboxMode, next.webSearch));
  emit stateChanged();
}

void WorkerController::handleDispatch(const QJsonObject& msg) {
  const QString runId = msg.value(QStringLiteral("runId")).toString();
  if (busy_) {
    tcp_.send(Protocol::makeResult(runId, false, {},
                                   QStringLiteral("worker busy")));
    return;
  }

  busy_ = true;
  currentRunId_ = runId;
  emit stateChanged();

  tcp_.send(Protocol::makeHeartbeat(settings_.workerId, true, 0));
  tcp_.send(Protocol::makeProgress(runId, QStringLiteral("accepted dispatch")));
  emit progressLine(QStringLiteral("accepted dispatch"));

  QString cwd = msg.value(QStringLiteral("cwd")).toString();
  if (cwd.isEmpty()) {
    cwd = QDir(settings_.workRoot).filePath(runId);
  }
  const QString prompt = msg.value(QStringLiteral("prompt")).toString();
  runner_.run(runId, prompt, cwd);
}

void WorkerController::onCodexProgress(const QString& runId,
                                       const QString& message) {
  if (runId != currentRunId_) {
    return;
  }
  tcp_.send(Protocol::makeProgress(runId, message));
  emit progressLine(message);
}

void WorkerController::onCodexFinished(const QString& runId, bool ok,
                                       const QString& output,
                                       const QString& error) {
  if (ok) {
    tcp_.send(Protocol::makeResult(runId, true, output, {}));
    emit statusMessage(
        QStringLiteral("run %1 succeeded (%2 chars)").arg(runId).arg(output.size()));
  } else {
    lastError_ = error;
    tcp_.send(Protocol::makeResult(runId, false, {}, error));
    emit statusMessage(QStringLiteral("run %1 failed: %2").arg(runId, error));
  }

  busy_ = false;
  currentRunId_.clear();
  tcp_.send(Protocol::makeHeartbeat(settings_.workerId, false, 1));
  emit stateChanged();
}
