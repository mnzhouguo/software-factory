#include "net/Protocol.h"

#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonParseError>

namespace Protocol {

QByteArray encodeFrame(const QJsonObject& msg) {
  return QJsonDocument(msg).toJson(QJsonDocument::Compact) + '\n';
}

void LineFramer::feed(const QByteArray& chunk,
                      const std::function<void(const QJsonObject&)>& onMessage) {
  buffer_.append(chunk);
  while (true) {
    const int idx = buffer_.indexOf('\n');
    if (idx < 0) {
      break;
    }
    QByteArray line = buffer_.left(idx).trimmed();
    buffer_.remove(0, idx + 1);
    if (line.isEmpty()) {
      continue;
    }
    QJsonParseError err;
    const QJsonDocument doc = QJsonDocument::fromJson(line, &err);
    if (err.error != QJsonParseError::NoError || !doc.isObject()) {
      onMessage(QJsonObject{{QStringLiteral("type"), QStringLiteral("error")},
                            {QStringLiteral("message"),
                             QStringLiteral("invalid json frame: %1")
                                 .arg(err.errorString())}});
      continue;
    }
    onMessage(doc.object());
  }
}

QJsonObject makeRegister(const QString& workerId, const QString& token,
                         const QString& name, const QStringList& labels) {
  QJsonArray labelArr;
  for (const auto& label : labels) {
    labelArr.append(label);
  }
  return QJsonObject{{QStringLiteral("type"), QStringLiteral("register")},
                     {QStringLiteral("workerId"), workerId},
                     {QStringLiteral("token"), token},
                     {QStringLiteral("name"), name},
                     {QStringLiteral("labels"), labelArr}};
}

QJsonObject makeHeartbeat(const QString& workerId, bool busy, int capacity) {
  return QJsonObject{{QStringLiteral("type"), QStringLiteral("heartbeat")},
                     {QStringLiteral("workerId"), workerId},
                     {QStringLiteral("busy"), busy},
                     {QStringLiteral("capacity"), capacity}};
}

QJsonObject makeProgress(const QString& runId, const QString& message) {
  return QJsonObject{{QStringLiteral("type"), QStringLiteral("progress")},
                     {QStringLiteral("runId"), runId},
                     {QStringLiteral("message"), message}};
}

QJsonObject makeResult(const QString& runId, bool ok, const QString& output,
                       const QString& error) {
  QJsonObject obj{{QStringLiteral("type"), QStringLiteral("result")},
                  {QStringLiteral("runId"), runId},
                  {QStringLiteral("ok"), ok}};
  if (!output.isEmpty()) {
    obj.insert(QStringLiteral("output"), output);
  }
  if (!error.isEmpty()) {
    obj.insert(QStringLiteral("error"), error);
  }
  return obj;
}

QJsonObject makeConfigureOk(const QString& workerId, const QJsonObject& config,
                            const QString& requestId) {
  QJsonObject obj{{QStringLiteral("type"), QStringLiteral("configure_ok")},
                  {QStringLiteral("workerId"), workerId},
                  {QStringLiteral("config"), config}};
  if (!requestId.isEmpty()) {
    obj.insert(QStringLiteral("requestId"), requestId);
  }
  return obj;
}

QJsonObject makeConfigureError(const QString& workerId, const QString& message,
                               const QString& requestId) {
  QJsonObject obj{{QStringLiteral("type"), QStringLiteral("configure_error")},
                  {QStringLiteral("workerId"), workerId},
                  {QStringLiteral("message"), message}};
  if (!requestId.isEmpty()) {
    obj.insert(QStringLiteral("requestId"), requestId);
  }
  return obj;
}

}  // namespace Protocol
