#include "net/TcpClient.h"

TcpClient::TcpClient(QObject* parent) : QObject(parent) {
  connect(&socket_, &QTcpSocket::connected, this, &TcpClient::onConnected);
  connect(&socket_, &QTcpSocket::disconnected, this,
          &TcpClient::onDisconnected);
  connect(&socket_, &QTcpSocket::readyRead, this, &TcpClient::onReadyRead);
  connect(&socket_, &QTcpSocket::errorOccurred, this, &TcpClient::onError);
}

void TcpClient::connectToHost(const QString& host, quint16 port) {
  host_ = host;
  port_ = port;
  if (socket_.state() != QAbstractSocket::UnconnectedState) {
    socket_.abort();
  }
  socket_.connectToHost(host, port);
}

void TcpClient::disconnectFromHost() {
  socket_.disconnectFromHost();
}

void TcpClient::send(const QJsonObject& msg) {
  if (socket_.state() != QAbstractSocket::ConnectedState) {
    return;
  }
  const QString type = msg.value(QStringLiteral("type")).toString();
  QJsonObject logged = msg;
  if (type == QStringLiteral("register")) {
    logged.insert(QStringLiteral("token"), QStringLiteral("***"));
  }
  emit traffic(QStringLiteral("out"), type, logged);
  socket_.write(Protocol::encodeFrame(msg));
}

bool TcpClient::isConnected() const {
  return socket_.state() == QAbstractSocket::ConnectedState;
}

void TcpClient::onReadyRead() {
  framer_.feed(socket_.readAll(), [this](const QJsonObject& msg) {
    const QString type = msg.value(QStringLiteral("type")).toString();
    emit traffic(QStringLiteral("in"), type, msg);
    emit messageReceived(msg);
  });
}

void TcpClient::onConnected() {
  emit traffic(QStringLiteral("sys"), QStringLiteral("socket_open"),
               QJsonObject{{QStringLiteral("host"), host_},
                           {QStringLiteral("port"), port_}});
  emit connectedChanged(true);
}

void TcpClient::onDisconnected() {
  emit traffic(QStringLiteral("sys"), QStringLiteral("socket_close"),
               QJsonObject{{QStringLiteral("reason"),
                            QStringLiteral("platform disconnected")}});
  emit connectedChanged(false);
}

void TcpClient::onError(QAbstractSocket::SocketError) {
  emit socketError(socket_.errorString());
}
