#include "config/Settings.h"

#include <QCoreApplication>
#include <QDir>
#include <QFile>
#include <QHostInfo>
#include <QIODevice>
#include <QSettings>
#include <QStandardPaths>

namespace {

QString findRepoEnvFile() {
  QDir dir(QCoreApplication::applicationDirPath());
  for (int i = 0; i < 6; ++i) {
    const QString candidate = dir.filePath(QStringLiteral("../.env"));
    if (QFile::exists(QDir::cleanPath(candidate))) {
      return QDir::cleanPath(candidate);
    }
    const QString here = dir.filePath(QStringLiteral(".env"));
    if (QFile::exists(here)) {
      return here;
    }
    if (!dir.cdUp()) {
      break;
    }
  }
  return {};
}

QString envValue(const QString& key) {
  return qEnvironmentVariable(key.toUtf8().constData()).trimmed();
}

void applyDotEnv(const QString& path) {
  QFile file(path);
  if (!file.open(QIODevice::ReadOnly | QIODevice::Text)) {
    return;
  }
  while (!file.atEnd()) {
    const QByteArray line = file.readLine().trimmed();
    if (line.isEmpty() || line.startsWith('#')) {
      continue;
    }
    const int eq = line.indexOf('=');
    if (eq <= 0) {
      continue;
    }
    const QByteArray key = line.left(eq).trimmed();
    QByteArray value = line.mid(eq + 1).trimmed();
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith('\'') && value.endsWith('\''))) {
      value = value.mid(1, value.size() - 2);
    }
    if (!qEnvironmentVariableIsSet(key.constData())) {
      qputenv(key.constData(), value);
    }
  }
}

}  // namespace

QString Settings::defaultWorkerId() {
  return QStringLiteral("local-%1").arg(QHostInfo::localHostName());
}

QString Settings::repoRootEnvPath() {
  return findRepoEnvFile();
}

Settings Settings::load() {
  const QString envPath = findRepoEnvFile();
  if (!envPath.isEmpty()) {
    applyDotEnv(envPath);
  }

  QSettings ini(QSettings::IniFormat, QSettings::UserScope,
                QStringLiteral("oh-server-ma"),
                QStringLiteral("agent-daemon-cpp"));

  Settings s;
  s.platformHost =
      ini.value(QStringLiteral("platformHost"),
                envValue(QStringLiteral("AGENT_TCP_HOST")).isEmpty()
                    ? QStringLiteral("127.0.0.1")
                    : envValue(QStringLiteral("AGENT_TCP_HOST")))
          .toString()
          .trimmed();
  if (s.platformHost == QStringLiteral("0.0.0.0")) {
    s.platformHost = QStringLiteral("127.0.0.1");
  }

  const QString portEnv = envValue(QStringLiteral("AGENT_TCP_PORT"));
  s.platformPort =
      ini.value(QStringLiteral("platformPort"),
                portEnv.isEmpty() ? 3790 : portEnv.toInt())
          .toInt();

  const QString tokenEnv = envValue(QStringLiteral("AGENT_WORKER_TOKEN"));
  s.workerToken =
      ini.value(QStringLiteral("workerToken"),
                tokenEnv.isEmpty() ? QStringLiteral("dev-worker-token")
                                   : tokenEnv)
          .toString()
          .trimmed();

  const QString idEnv = envValue(QStringLiteral("AGENT_WORKER_ID"));
  s.workerId = ini.value(QStringLiteral("workerId"),
                         idEnv.isEmpty() ? defaultWorkerId() : idEnv)
                   .toString()
                   .trimmed();

  const QString nameEnv = envValue(QStringLiteral("AGENT_WORKER_NAME"));
  s.workerName =
      ini.value(QStringLiteral("workerName"),
                nameEnv.isEmpty() ? s.workerId : nameEnv)
          .toString()
          .trimmed();

  const QString binEnv = envValue(QStringLiteral("CODEX_BIN"));
  s.codexBin =
      ini.value(QStringLiteral("codexBin"), binEnv).toString().trimmed();

  const QString modelEnv = envValue(QStringLiteral("AGENT_CODEX_MODEL"));
  s.codexModel =
      ini.value(QStringLiteral("codexModel"), modelEnv).toString().trimmed();

  const QString dataRoot =
      QStandardPaths::writableLocation(QStandardPaths::AppDataLocation);
  s.workRoot =
      ini.value(QStringLiteral("workRoot"),
                QDir(dataRoot).filePath(QStringLiteral("workspaces")))
          .toString();
  QDir().mkpath(s.workRoot);
  return s;
}

void Settings::save() const {
  QSettings ini(QSettings::IniFormat, QSettings::UserScope,
                QStringLiteral("oh-server-ma"),
                QStringLiteral("agent-daemon-cpp"));
  ini.setValue(QStringLiteral("platformHost"), platformHost);
  ini.setValue(QStringLiteral("platformPort"), platformPort);
  ini.setValue(QStringLiteral("workerToken"), workerToken);
  ini.setValue(QStringLiteral("workerId"), workerId);
  ini.setValue(QStringLiteral("workerName"), workerName);
  ini.setValue(QStringLiteral("codexBin"), codexBin);
  ini.setValue(QStringLiteral("codexModel"), codexModel);
  ini.setValue(QStringLiteral("workRoot"), workRoot);
}
