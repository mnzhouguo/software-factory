#pragma once

#include <QString>

struct Settings {
  QString platformHost = QStringLiteral("127.0.0.1");
  int platformPort = 3790;
  QString workerToken = QStringLiteral("dev-worker-token");
  QString workerId;
  QString workerName;
  QString codexBin;
  QString codexModel;
  QString workRoot;

  static Settings load();
  void save() const;
  static QString defaultWorkerId();
  static QString repoRootEnvPath();
};
