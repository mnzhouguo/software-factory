#pragma once

#include "net/Protocol.h"

#include <QObject>
#include <QTcpSocket>
#include <QTimer>

class TcpClient : public QObject {
  Q_OBJECT
 public:
  explicit TcpClient(QObject* parent = nullptr);

  void connectToHost(const QString& host, quint16 port);
  void disconnectFromHost();
  void send(const QJsonObject& msg);
  bool isConnected() const;

 signals:
  void connectedChanged(bool connected);
  void messageReceived(const QJsonObject& msg);
  void traffic(const QString& direction, const QString& type,
               const QJsonObject& payload);
  void socketError(const QString& message);

 private:
  void onReadyRead();
  void onConnected();
  void onDisconnected();
  void onError(QAbstractSocket::SocketError error);

  QTcpSocket socket_;
  Protocol::LineFramer framer_;
  QString host_;
  quint16 port_ = 0;
};
