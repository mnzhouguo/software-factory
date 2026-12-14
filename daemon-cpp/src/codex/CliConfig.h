#pragma once

#include <QJsonObject>
#include <QString>

struct CliConfig {
  // read-only | workspace-write | danger-full-access | approve-for-me | bypass
  QString sandboxMode = QStringLiteral("bypass");
  QString model;
  bool forceHttps = true;
  // cached | live | indexed | disabled
  QString webSearch = QStringLiteral("live");
  bool skipGitRepoCheck = true;
  bool ephemeral = true;
  bool ignoreUserConfig = false;
  QString httpsProxy;
  // on-request | never
  QString approvalPolicy = QStringLiteral("never");

  static CliConfig fromEnvDefaults();
  static CliConfig fromJson(const QJsonObject& obj, const CliConfig& fallback);
  QJsonObject toJson() const;
};
