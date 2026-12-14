#pragma once

#include "codex/CliConfig.h"

#include <QObject>
#include <QProcess>
#include <QString>

class CodexRunner : public QObject {
  Q_OBJECT
 public:
  explicit CodexRunner(QObject* parent = nullptr);

  void setCodexBinHint(const QString& bin);
  void setModel(const QString& model);
  void setCliConfig(const CliConfig& config);
  CliConfig cliConfig() const { return cli_; }

  QString resolvedBin() const;
  bool isRunning() const;

  void run(const QString& runId, const QString& prompt, const QString& cwd);
  void cancel();

 signals:
  void progress(const QString& runId, const QString& message);
  void finished(const QString& runId, bool ok, const QString& output,
                const QString& error);

 private:
  QString resolveBin() const;
  void onReadyRead();
  void onFinished(int exitCode, QProcess::ExitStatus status);
  void handleJsonLine(const QByteArray& line);

  QProcess process_;
  QString binHint_;
  QString model_;  // local settings fallback when cli_.model empty
  CliConfig cli_ = CliConfig::fromEnvDefaults();
  QString currentRunId_;
  QString finalText_;
  QString lastError_;
  QByteArray stdoutBuffer_;
  QString outputLastMessagePath_;
};
