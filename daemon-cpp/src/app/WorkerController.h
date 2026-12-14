#pragma once

#include "codex/CodexRunner.h"
#include "config/Settings.h"
#include "net/TcpClient.h"

#include <QObject>
#include <QTimer>

class WorkerController : public QObject {
  Q_OBJECT
 public:
  explicit WorkerController(QObject* parent = nullptr);

  Settings settings() const { return settings_; }
  void applySettings(const Settings& settings);
  void start();
  void stop();

  bool connected() const { return connected_; }
  bool registered() const { return registered_; }
  bool busy() const { return busy_; }
  QString currentRunId() const { return currentRunId_; }
  QString lastError() const { return lastError_; }
  QString codexBin() const { return runner_.resolvedBin(); }

 signals:
  void stateChanged();
  void progressLine(const QString& line);
  void traffic(const QString& direction, const QString& type,
               const QJsonObject& payload);
  void statusMessage(const QString& message);

 private:
  void onConnectedChanged(bool connected);
  void onMessage(const QJsonObject& msg);
  void onCodexProgress(const QString& runId, const QString& message);
  void onCodexFinished(const QString& runId, bool ok, const QString& output,
                       const QString& error);
  void sendRegister();
  void sendHeartbeat();
  void handleDispatch(const QJsonObject& msg);
  void handleConfigure(const QJsonObject& msg);

  Settings settings_;
  TcpClient tcp_;
  CodexRunner runner_;
  QTimer heartbeat_;
  QTimer reconnect_;

  bool connected_ = false;
  bool registered_ = false;
  bool busy_ = false;
  QString currentRunId_;
  QString lastError_;
  QString startedAt_;
};
