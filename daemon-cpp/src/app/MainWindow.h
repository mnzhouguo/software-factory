#pragma once

#include "app/WorkerController.h"

#include <QMainWindow>

class QLabel;
class QLineEdit;
class QListWidget;
class QPlainTextEdit;
class QPushButton;
class QStackedWidget;
class QTableWidget;
class QWidget;

class MainWindow : public QMainWindow {
  Q_OBJECT
 public:
  explicit MainWindow(WorkerController* controller, QWidget* parent = nullptr);

 protected:
  void showEvent(QShowEvent* event) override;

 private:
  struct StatusChip {
    QWidget* root = nullptr;
    QLabel* icon = nullptr;
    QLabel* text = nullptr;
  };

  void applyProductStyle();
  void rebuildUi();
  QWidget* buildOverviewPage();
  QWidget* buildMonitorPage();
  QWidget* buildTrafficPage();
  QWidget* buildSettingsPage();
  QWidget* makeEmptyState(const QString& iconName, const QString& title,
                          const QString& detail);
  StatusChip makeStatusChip();
  void setChip(StatusChip& chip, const QString& objectName, const QString& text,
               const QString& iconName, const QColor& iconTint);
  void decorateCard(QWidget* card);
  void refreshState();
  void applyFormToSettings();
  void appendTraffic(const QString& direction, const QString& type,
                     const QJsonObject& payload);
  void appendProgress(const QString& line);
  void clearTrafficView();
  void loadSettingsForm();
  void updateEmptyStates();

  WorkerController* controller_ = nullptr;

  QListWidget* navList_ = nullptr;
  QStackedWidget* stack_ = nullptr;
  QLabel* sidebarLiveDot_ = nullptr;
  QLabel* sidebarLiveText_ = nullptr;

  QLabel* statusHeadline_ = nullptr;
  QLabel* statusDetail_ = nullptr;
  StatusChip connChip_;
  StatusChip busyChip_;
  StatusChip runChip_;
  QPushButton* primaryActionBtn_ = nullptr;
  QPushButton* reconnectBtn_ = nullptr;

  QPlainTextEdit* progressView_ = nullptr;
  QLabel* monitorRunLabel_ = nullptr;
  QWidget* monitorEmpty_ = nullptr;
  QStackedWidget* monitorStack_ = nullptr;
  QPushButton* clearProgressBtn_ = nullptr;

  QTableWidget* trafficTable_ = nullptr;
  QPlainTextEdit* trafficDetail_ = nullptr;
  QWidget* trafficEmpty_ = nullptr;
  QStackedWidget* trafficStack_ = nullptr;
  QPushButton* clearTrafficBtn_ = nullptr;

  QLineEdit* hostEdit_ = nullptr;
  QLineEdit* portEdit_ = nullptr;
  QLineEdit* tokenEdit_ = nullptr;
  QLineEdit* workerIdEdit_ = nullptr;
  QLineEdit* workerNameEdit_ = nullptr;
  QLineEdit* modelEdit_ = nullptr;
  QLineEdit* codexBinEdit_ = nullptr;
  QLineEdit* workRootEdit_ = nullptr;
  QLabel* runtimeWorkerLabel_ = nullptr;
  QLabel* runtimePlatformLabel_ = nullptr;
  QLabel* runtimeCodexLabel_ = nullptr;
  QLabel* settingsFeedback_ = nullptr;

  QLabel* statusBarLabel_ = nullptr;
};
