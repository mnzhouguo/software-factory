#pragma once

#include <QByteArray>
#include <QJsonObject>
#include <QString>
#include <QStringList>
#include <functional>

namespace Protocol {

QByteArray encodeFrame(const QJsonObject& msg);

class LineFramer {
 public:
  void feed(const QByteArray& chunk,
            const std::function<void(const QJsonObject&)>& onMessage);

 private:
  QByteArray buffer_;
};

QJsonObject makeRegister(const QString& workerId, const QString& token,
                         const QString& name, const QStringList& labels);
QJsonObject makeHeartbeat(const QString& workerId, bool busy, int capacity);
QJsonObject makeProgress(const QString& runId, const QString& message);
QJsonObject makeResult(const QString& runId, bool ok, const QString& output,
                       const QString& error);
QJsonObject makeConfigureOk(const QString& workerId, const QJsonObject& config,
                            const QString& requestId = {});
QJsonObject makeConfigureError(const QString& workerId, const QString& message,
                               const QString& requestId = {});

}  // namespace Protocol
