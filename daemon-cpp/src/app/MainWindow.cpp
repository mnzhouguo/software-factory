#include "app/MainWindow.h"

#include "app/Icons.h"
#include "app/TechSidebar.h"
#include "app/WindowChrome.h"

#include <QFormLayout>
#include <QFrame>
#include <QGraphicsDropShadowEffect>
#include <QGroupBox>
#include <QHBoxLayout>
#include <QHeaderView>
#include <QJsonDocument>
#include <QLabel>
#include <QLineEdit>
#include <QListWidget>
#include <QListWidgetItem>
#include <QMessageBox>
#include <QPlainTextEdit>
#include <QPushButton>
#include <QScrollArea>
#include <QShowEvent>
#include <QSplitter>
#include <QStackedWidget>
#include <QStatusBar>
#include <QStyle>
#include <QTableWidget>
#include <QVBoxLayout>
#include <QWidget>

namespace {

QLabel* makeMuted(const QString& text, QWidget* parent = nullptr) {
  auto* label = new QLabel(text, parent);
  label->setObjectName(QStringLiteral("mutedLabel"));
  label->setWordWrap(true);
  return label;
}

QFrame* makeCard(QWidget* parent = nullptr) {
  auto* card = new QFrame(parent);
  card->setObjectName(QStringLiteral("card"));
  card->setFrameShape(QFrame::NoFrame);
  return card;
}

}  // namespace

MainWindow::MainWindow(WorkerController* controller, QWidget* parent)
    : QMainWindow(parent), controller_(controller) {
  setWindowTitle(QStringLiteral("OH Agent · 远端 Worker"));
  resize(1280, 820);
  setMinimumSize(960, 640);
  applyProductStyle();
  rebuildUi();
  loadSettingsForm();
  refreshState();
  WindowChrome::apply(this);

  connect(controller_, &WorkerController::stateChanged, this,
          &MainWindow::refreshState);
  connect(controller_, &WorkerController::progressLine, this,
          &MainWindow::appendProgress);
  connect(controller_, &WorkerController::traffic, this,
          &MainWindow::appendTraffic);
  connect(controller_, &WorkerController::statusMessage, this,
          [this](const QString& msg) { statusBarLabel_->setText(msg); });
}

void MainWindow::showEvent(QShowEvent* event) {
  QMainWindow::showEvent(event);
  // HWND is fully ready after first show; re-apply dark caption.
  WindowChrome::apply(this);
}

void MainWindow::decorateCard(QWidget* card) {
  auto* shadow = new QGraphicsDropShadowEffect(card);
  shadow->setBlurRadius(28);
  shadow->setOffset(0, 8);
  shadow->setColor(QColor(15, 23, 42, 28));
  card->setGraphicsEffect(shadow);
}

void MainWindow::applyProductStyle() {
  setStyleSheet(QStringLiteral(R"(
    QMainWindow {
      background: #0B172A;
      color: #0F172A;
      font-family: "Segoe UI", "Microsoft YaHei UI", sans-serif;
      font-size: 13px;
    }
    QWidget#pageRoot {
      background: transparent;
      color: #0F172A;
      font-family: "Segoe UI", "Microsoft YaHei UI", sans-serif;
      font-size: 13px;
    }
    QFrame#sidebar {
      background: transparent;
      border: 1px solid rgba(125, 211, 252, 0.18);
      border-radius: 18px;
    }
    QFrame#contentShell {
      background: #F1F5F9;
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: 18px;
    }
    QStackedWidget#contentStack {
      background: transparent;
      border: none;
    }
    QLabel#brandTitle {
      color: #F8FAFC;
      font-size: 18px;
      font-weight: 700;
    }
    QLabel#brandSub {
      color: #94A3B8;
      font-size: 12px;
    }
    QFrame#navDivider {
      background: rgba(148,163,184,0.28);
      max-height: 1px;
      min-height: 1px;
      border: none;
    }
    QListWidget#navList {
      background: transparent;
      border: none;
      outline: none;
      padding: 4px;
      color: #E2E8F0;
      font-size: 16px;
      font-weight: 500;
      icon-size: 20px;
    }
    QListWidget#navList::item {
      min-height: 48px;
      padding: 12px 14px;
      margin: 4px 0;
      border-radius: 10px;
      border: 1px solid transparent;
    }
    QListWidget#navList::item:selected {
      background: rgba(37, 99, 235, 0.92);
      color: #FFFFFF;
      font-weight: 600;
      border: 1px solid rgba(147, 197, 253, 0.35);
    }
    QListWidget#navList::item:hover:!selected {
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(148,163,184,0.18);
    }
    QWidget#livePill {
      background: rgba(15, 23, 42, 0.35);
      border: 1px solid rgba(148,163,184,0.25);
      border-radius: 999px;
    }
    QLabel#liveText {
      color: #CBD5E1;
      font-size: 12px;
      font-weight: 600;
    }
    QFrame#card, QFrame#heroCard {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 16px;
    }
    QLabel#pageTitle {
      font-size: 24px;
      font-weight: 700;
      color: #0F172A;
    }
    QLabel#pageSub, QLabel#mutedLabel {
      color: #64748B;
      font-size: 13px;
    }
    QLabel#heroTitle {
      font-size: 28px;
      font-weight: 700;
      color: #0F172A;
    }
    QLabel#heroDetail {
      color: #475569;
      font-size: 14px;
      line-height: 1.45;
    }
    QLabel#emptyTitle {
      color: #0F172A;
      font-size: 16px;
      font-weight: 600;
    }
    QLabel#emptyDetail {
      color: #64748B;
      font-size: 13px;
    }
    QWidget#chipOk, QWidget#chipWarn, QWidget#chipBad, QWidget#chipNeutral {
      border-radius: 999px;
    }
    QWidget#chipOk { background: #ECFDF5; border: 1px solid #A7F3D0; }
    QWidget#chipWarn { background: #FFF7ED; border: 1px solid #FDBA74; }
    QWidget#chipBad { background: #FEF2F2; border: 1px solid #FECACA; }
    QWidget#chipNeutral { background: #F8FAFC; border: 1px solid #E2E8F0; }
    QLabel#chipTextOk { color: #047857; font-weight: 600; }
    QLabel#chipTextWarn { color: #C2410C; font-weight: 600; }
    QLabel#chipTextBad { color: #B91C1C; font-weight: 600; }
    QLabel#chipTextNeutral { color: #334155; font-weight: 600; }
    QLabel#runtimeValue { color: #0F172A; font-size: 13px; }
    QLabel#fieldHint {
      color: #94A3B8;
      font-size: 11px;
    }
    QGroupBox {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 14px;
      margin-top: 14px;
      padding: 18px 16px 14px;
      font-weight: 600;
    }
    QGroupBox::title {
      subcontrol-origin: margin;
      left: 14px;
      padding: 0 6px;
      color: #1E3A5F;
    }
    QLineEdit, QPlainTextEdit, QTableWidget {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 10px;
      padding: 9px 10px;
      selection-background-color: #2563EB;
    }
    QLineEdit:focus, QPlainTextEdit:focus { border: 2px solid #1E3A5F; }
    QPlainTextEdit#consoleView {
      background: #0B1220;
      color: #D9E2EC;
      border: 1px solid #1E293B;
      border-radius: 12px;
      font-family: Consolas, "Cascadia Mono", monospace;
      font-size: 12px;
      padding: 12px;
    }
    QPushButton {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 10px;
      padding: 10px 16px;
      min-height: 36px;
    }
    QPushButton:hover { background: #F8FAFC; border-color: #CBD5E1; }
    QPushButton#primaryBtn {
      background: #2563EB;
      border: 1px solid #2563EB;
      color: #FFFFFF;
      font-weight: 600;
      min-width: 140px;
    }
    QPushButton#primaryBtn:hover { background: #1D4ED8; }
    QPushButton#ghostBtn {
      background: rgba(255,255,255,0.72);
      border: 1px solid #CBD5E1;
      color: #334155;
    }
    QHeaderView::section {
      background: #F8FAFC;
      color: #64748B;
      border: none;
      border-bottom: 1px solid #E2E8F0;
      padding: 9px;
      font-weight: 600;
    }
    QTableWidget {
      gridline-color: #F1F5F9;
      selection-background-color: #DBEAFE;
      selection-color: #0F172A;
      alternate-background-color: #F8FAFC;
    }
    QStatusBar {
      background: #0B172A;
      border-top: none;
      color: #94A3B8;
    }
    QStatusBar QLabel { color: #94A3B8; padding-left: 8px; }
  )"));
}

MainWindow::StatusChip MainWindow::makeStatusChip() {
  StatusChip chip;
  chip.root = new QWidget;
  chip.root->setObjectName(QStringLiteral("chipNeutral"));
  auto* lay = new QHBoxLayout(chip.root);
  lay->setContentsMargins(10, 6, 12, 6);
  lay->setSpacing(8);
  chip.icon = new QLabel;
  chip.icon->setFixedSize(18, 18);
  chip.icon->setScaledContents(true);
  chip.text = new QLabel(QStringLiteral("—"));
  chip.text->setObjectName(QStringLiteral("chipTextNeutral"));
  lay->addWidget(chip.icon);
  lay->addWidget(chip.text);
  return chip;
}

void MainWindow::setChip(StatusChip& chip, const QString& objectName,
                         const QString& text, const QString& iconName,
                         const QColor& iconTint) {
  chip.root->setObjectName(objectName);
  chip.text->setText(text);
  if (objectName == QStringLiteral("chipOk")) {
    chip.text->setObjectName(QStringLiteral("chipTextOk"));
  } else if (objectName == QStringLiteral("chipWarn")) {
    chip.text->setObjectName(QStringLiteral("chipTextWarn"));
  } else if (objectName == QStringLiteral("chipBad")) {
    chip.text->setObjectName(QStringLiteral("chipTextBad"));
  } else {
    chip.text->setObjectName(QStringLiteral("chipTextNeutral"));
  }
  chip.icon->setPixmap(Icons::pixmap(iconName, 18, iconTint));
  chip.root->style()->unpolish(chip.root);
  chip.root->style()->polish(chip.root);
  chip.text->style()->unpolish(chip.text);
  chip.text->style()->polish(chip.text);
  chip.root->update();
}

QWidget* MainWindow::makeEmptyState(const QString& iconName, const QString& title,
                                    const QString& detail) {
  auto* wrap = new QWidget;
  auto* lay = new QVBoxLayout(wrap);
  lay->setContentsMargins(24, 40, 24, 40);
  lay->setSpacing(10);
  lay->setAlignment(Qt::AlignCenter);

  auto* icon = new QLabel;
  icon->setFixedSize(40, 40);
  icon->setPixmap(
      Icons::pixmap(iconName, 40, QColor(QStringLiteral("#94A3B8"))));
  icon->setScaledContents(true);
  icon->setAlignment(Qt::AlignCenter);

  auto* titleLabel = new QLabel(title);
  titleLabel->setObjectName(QStringLiteral("emptyTitle"));
  titleLabel->setAlignment(Qt::AlignCenter);
  auto* detailLabel = new QLabel(detail);
  detailLabel->setObjectName(QStringLiteral("emptyDetail"));
  detailLabel->setAlignment(Qt::AlignCenter);
  detailLabel->setWordWrap(true);

  lay->addStretch();
  lay->addWidget(icon, 0, Qt::AlignHCenter);
  lay->addWidget(titleLabel);
  lay->addWidget(detailLabel);
  lay->addStretch();
  return wrap;
}

void MainWindow::rebuildUi() {
  auto* central = new QWidget(this);
  setCentralWidget(central);
  auto* root = new QHBoxLayout(central);
  root->setContentsMargins(12, 12, 12, 12);
  root->setSpacing(12);

  auto* sidebar = new TechSidebar;
  sidebar->setFixedWidth(248);
  sidebar->setAttribute(Qt::WA_StyledBackground, true);
  auto* sideLay = new QVBoxLayout(sidebar);
  sideLay->setContentsMargins(18, 24, 18, 18);
  sideLay->setSpacing(6);

  auto* brandRow = new QHBoxLayout;
  auto* brandIcon = new QLabel;
  brandIcon->setFixedSize(24, 24);
  brandIcon->setPixmap(
      Icons::pixmap(QStringLiteral("spark.svg"), 24, QColor(QStringLiteral("#7DD3FC"))));
  brandIcon->setScaledContents(true);
  auto* brandCol = new QVBoxLayout;
  brandCol->setSpacing(2);
  auto* brand = new QLabel(QStringLiteral("OH Agent"));
  brand->setObjectName(QStringLiteral("brandTitle"));
  auto* brandSub = new QLabel(QStringLiteral("远端 Worker 控制台"));
  brandSub->setObjectName(QStringLiteral("brandSub"));
  brandCol->addWidget(brand);
  brandCol->addWidget(brandSub);
  brandRow->addWidget(brandIcon, 0, Qt::AlignTop);
  brandRow->addSpacing(10);
  brandRow->addLayout(brandCol, 1);
  sideLay->addLayout(brandRow);
  sideLay->addSpacing(14);

  auto* divider = new QFrame;
  divider->setObjectName(QStringLiteral("navDivider"));
  sideLay->addWidget(divider);
  sideLay->addSpacing(10);

  navList_ = new QListWidget;
  navList_->setObjectName(QStringLiteral("navList"));
  navList_->setFocusPolicy(Qt::NoFocus);
  navList_->setIconSize(QSize(20, 20));
  const QColor navTint(QStringLiteral("#E2E8F0"));
  navList_->addItem(new QListWidgetItem(
      Icons::icon(QStringLiteral("overview.svg"), 20, navTint),
      QStringLiteral("概览")));
  navList_->addItem(new QListWidgetItem(
      Icons::icon(QStringLiteral("monitor.svg"), 20, navTint),
      QStringLiteral("任务监控")));
  navList_->addItem(new QListWidgetItem(
      Icons::icon(QStringLiteral("traffic.svg"), 20, navTint),
      QStringLiteral("通信流水")));
  navList_->addItem(new QListWidgetItem(
      Icons::icon(QStringLiteral("settings.svg"), 20, navTint),
      QStringLiteral("设置")));
  navList_->setCurrentRow(0);
  sideLay->addWidget(navList_, 1);

  auto* livePill = new QWidget;
  livePill->setObjectName(QStringLiteral("livePill"));
  auto* liveLay = new QHBoxLayout(livePill);
  liveLay->setContentsMargins(10, 8, 12, 8);
  liveLay->setSpacing(8);
  sidebarLiveDot_ = new QLabel;
  sidebarLiveDot_->setFixedSize(10, 10);
  sidebarLiveDot_->setStyleSheet(
      QStringLiteral("background:#94A3B8;border-radius:5px;"));
  sidebarLiveText_ = new QLabel(QStringLiteral("离线"));
  sidebarLiveText_->setObjectName(QStringLiteral("liveText"));
  liveLay->addWidget(sidebarLiveDot_);
  liveLay->addWidget(sidebarLiveText_, 1);
  sideLay->addWidget(livePill);

  auto* version = new QLabel(QStringLiteral("Codex CLI · TCP Worker"));
  version->setObjectName(QStringLiteral("brandSub"));
  sideLay->addWidget(version);

  auto* contentShell = new QFrame;
  contentShell->setObjectName(QStringLiteral("contentShell"));
  contentShell->setAttribute(Qt::WA_StyledBackground, true);
  auto* shellLay = new QVBoxLayout(contentShell);
  shellLay->setContentsMargins(0, 0, 0, 0);
  shellLay->setSpacing(0);

  stack_ = new QStackedWidget;
  stack_->setObjectName(QStringLiteral("contentStack"));
  stack_->addWidget(buildOverviewPage());
  stack_->addWidget(buildMonitorPage());
  stack_->addWidget(buildTrafficPage());
  stack_->addWidget(buildSettingsPage());
  shellLay->addWidget(stack_);

  root->addWidget(sidebar);
  root->addWidget(contentShell, 1);

  statusBarLabel_ = new QLabel(QStringLiteral("就绪"));
  statusBar()->addWidget(statusBarLabel_, 1);

  connect(navList_, &QListWidget::currentRowChanged, stack_,
          &QStackedWidget::setCurrentIndex);
}

QWidget* MainWindow::buildOverviewPage() {
  auto* page = new QWidget;
  page->setObjectName(QStringLiteral("pageRoot"));
  auto* lay = new QVBoxLayout(page);
  lay->setContentsMargins(40, 36, 40, 36);
  lay->setSpacing(18);

  auto* title = new QLabel(QStringLiteral("概览"));
  title->setObjectName(QStringLiteral("pageTitle"));
  auto* sub = makeMuted(
      QStringLiteral("一眼确认 Worker 是否在线；细节配置已收纳到「设置」。"));
  lay->addWidget(title);
  lay->addWidget(sub);

  auto* hero = new QFrame;
  hero->setObjectName(QStringLiteral("heroCard"));
  decorateCard(hero);
  auto* heroLay = new QVBoxLayout(hero);
  heroLay->setContentsMargins(28, 28, 28, 28);
  heroLay->setSpacing(14);

  statusHeadline_ = new QLabel(QStringLiteral("正在连接…"));
  statusHeadline_->setObjectName(QStringLiteral("heroTitle"));
  statusDetail_ = new QLabel(
      QStringLiteral("连接平台后，即可接收并执行远端任务。"));
  statusDetail_->setObjectName(QStringLiteral("heroDetail"));
  statusDetail_->setWordWrap(true);
  heroLay->addWidget(statusHeadline_);
  heroLay->addWidget(statusDetail_);

  auto* chips = new QHBoxLayout;
  chips->setSpacing(10);
  connChip_ = makeStatusChip();
  busyChip_ = makeStatusChip();
  runChip_ = makeStatusChip();
  chips->addWidget(connChip_.root, 0, Qt::AlignLeft);
  chips->addWidget(busyChip_.root, 0, Qt::AlignLeft);
  chips->addWidget(runChip_.root, 0, Qt::AlignLeft);
  chips->addStretch();
  heroLay->addSpacing(4);
  heroLay->addLayout(chips);

  auto* actions = new QHBoxLayout;
  actions->setSpacing(10);
  primaryActionBtn_ = new QPushButton(QStringLiteral("查看任务监控"));
  primaryActionBtn_->setObjectName(QStringLiteral("primaryBtn"));
  primaryActionBtn_->setCursor(Qt::PointingHandCursor);
  primaryActionBtn_->setIcon(
      Icons::icon(QStringLiteral("monitor.svg"), 16, QColor(QStringLiteral("#FFFFFF"))));
  reconnectBtn_ = new QPushButton(QStringLiteral("重新连接"));
  reconnectBtn_->setObjectName(QStringLiteral("ghostBtn"));
  reconnectBtn_->setCursor(Qt::PointingHandCursor);
  reconnectBtn_->setIcon(
      Icons::icon(QStringLiteral("refresh.svg"), 16, QColor(QStringLiteral("#334155"))));
  auto* settingsLink = new QPushButton(QStringLiteral("设置"));
  settingsLink->setObjectName(QStringLiteral("ghostBtn"));
  settingsLink->setCursor(Qt::PointingHandCursor);
  settingsLink->setIcon(
      Icons::icon(QStringLiteral("settings.svg"), 16, QColor(QStringLiteral("#334155"))));
  actions->addWidget(primaryActionBtn_);
  actions->addWidget(reconnectBtn_);
  actions->addWidget(settingsLink);
  actions->addStretch();
  heroLay->addSpacing(10);
  heroLay->addLayout(actions);

  lay->addWidget(hero);
  lay->addStretch();

  connect(reconnectBtn_, &QPushButton::clicked, this, [this]() {
    controller_->stop();
    controller_->start();
    statusBarLabel_->setText(QStringLiteral("正在重新连接平台…"));
  });
  connect(settingsLink, &QPushButton::clicked, this, [this]() {
    navList_->setCurrentRow(3);
  });
  return page;
}

QWidget* MainWindow::buildMonitorPage() {
  auto* page = new QWidget;
  page->setObjectName(QStringLiteral("pageRoot"));
  auto* lay = new QVBoxLayout(page);
  lay->setContentsMargins(32, 28, 32, 28);
  lay->setSpacing(12);

  auto* head = new QHBoxLayout;
  auto* titleCol = new QVBoxLayout;
  auto* titleRow = new QHBoxLayout;
  auto* titleIcon = new QLabel;
  titleIcon->setFixedSize(22, 22);
  titleIcon->setPixmap(
      Icons::pixmap(QStringLiteral("monitor.svg"), 22, QColor(QStringLiteral("#2563EB"))));
  titleIcon->setScaledContents(true);
  auto* title = new QLabel(QStringLiteral("任务监控"));
  title->setObjectName(QStringLiteral("pageTitle"));
  titleRow->addWidget(titleIcon);
  titleRow->addSpacing(8);
  titleRow->addWidget(title);
  titleRow->addStretch();
  monitorRunLabel_ = makeMuted(QStringLiteral("当前无任务"));
  titleCol->addLayout(titleRow);
  titleCol->addWidget(monitorRunLabel_);
  head->addLayout(titleCol, 1);
  clearProgressBtn_ = new QPushButton(QStringLiteral("清空进度"));
  clearProgressBtn_->setObjectName(QStringLiteral("ghostBtn"));
  clearProgressBtn_->setCursor(Qt::PointingHandCursor);
  head->addWidget(clearProgressBtn_, 0, Qt::AlignTop);
  lay->addLayout(head);

  auto* card = makeCard();
  decorateCard(card);
  auto* cardLay = new QVBoxLayout(card);
  cardLay->setContentsMargins(12, 12, 12, 12);

  monitorStack_ = new QStackedWidget;
  monitorEmpty_ = makeEmptyState(
      QStringLiteral("inbox.svg"), QStringLiteral("还没有执行日志"),
      QStringLiteral("平台下发任务后，Codex 进度会实时出现在这里。"));
  progressView_ = new QPlainTextEdit;
  progressView_->setObjectName(QStringLiteral("consoleView"));
  progressView_->setReadOnly(true);
  monitorStack_->addWidget(monitorEmpty_);
  monitorStack_->addWidget(progressView_);
  cardLay->addWidget(monitorStack_);
  lay->addWidget(card, 1);

  connect(clearProgressBtn_, &QPushButton::clicked, this, [this]() {
    progressView_->clear();
    updateEmptyStates();
  });
  return page;
}

QWidget* MainWindow::buildTrafficPage() {
  auto* page = new QWidget;
  page->setObjectName(QStringLiteral("pageRoot"));
  auto* lay = new QVBoxLayout(page);
  lay->setContentsMargins(32, 28, 32, 28);
  lay->setSpacing(12);

  auto* head = new QHBoxLayout;
  auto* titleCol = new QVBoxLayout;
  auto* titleRow = new QHBoxLayout;
  auto* titleIcon = new QLabel;
  titleIcon->setFixedSize(22, 22);
  titleIcon->setPixmap(
      Icons::pixmap(QStringLiteral("traffic.svg"), 22, QColor(QStringLiteral("#2563EB"))));
  titleIcon->setScaledContents(true);
  auto* title = new QLabel(QStringLiteral("通信流水"));
  title->setObjectName(QStringLiteral("pageTitle"));
  titleRow->addWidget(titleIcon);
  titleRow->addSpacing(8);
  titleRow->addWidget(title);
  titleRow->addStretch();
  titleCol->addLayout(titleRow);
  titleCol->addWidget(
      makeMuted(QStringLiteral("核对 Worker 与平台之间的 TCP NDJSON 报文。")));
  head->addLayout(titleCol, 1);
  clearTrafficBtn_ = new QPushButton(QStringLiteral("清空流水"));
  clearTrafficBtn_->setObjectName(QStringLiteral("ghostBtn"));
  clearTrafficBtn_->setCursor(Qt::PointingHandCursor);
  head->addWidget(clearTrafficBtn_, 0, Qt::AlignTop);
  lay->addLayout(head);

  trafficStack_ = new QStackedWidget;
  trafficEmpty_ = makeEmptyState(
      QStringLiteral("traffic.svg"), QStringLiteral("暂无通信记录"),
      QStringLiteral("连接建立或任务下发后，报文会显示在这里。"));

  auto* content = new QWidget;
  auto* contentLay = new QHBoxLayout(content);
  contentLay->setContentsMargins(0, 0, 0, 0);
  auto* splitter = new QSplitter(Qt::Horizontal);
  trafficTable_ = new QTableWidget(0, 3);
  trafficTable_->setHorizontalHeaderLabels(
      {QStringLiteral("方向"), QStringLiteral("类型"), QStringLiteral("摘要")});
  trafficTable_->horizontalHeader()->setStretchLastSection(true);
  trafficTable_->setSelectionBehavior(QAbstractItemView::SelectRows);
  trafficTable_->setSelectionMode(QAbstractItemView::SingleSelection);
  trafficTable_->setAlternatingRowColors(true);
  trafficTable_->verticalHeader()->setVisible(false);
  trafficTable_->setShowGrid(false);
  splitter->addWidget(trafficTable_);

  auto* detailCard = makeCard();
  decorateCard(detailCard);
  auto* detailLay = new QVBoxLayout(detailCard);
  detailLay->setContentsMargins(12, 12, 12, 12);
  detailLay->addWidget(makeMuted(QStringLiteral("报文详情")));
  trafficDetail_ = new QPlainTextEdit;
  trafficDetail_->setObjectName(QStringLiteral("consoleView"));
  trafficDetail_->setReadOnly(true);
  trafficDetail_->setPlaceholderText(QStringLiteral("选择一条查看 JSON"));
  detailLay->addWidget(trafficDetail_);
  splitter->addWidget(detailCard);
  splitter->setStretchFactor(0, 3);
  splitter->setStretchFactor(1, 2);
  contentLay->addWidget(splitter);

  trafficStack_->addWidget(trafficEmpty_);
  trafficStack_->addWidget(content);
  lay->addWidget(trafficStack_, 1);

  connect(clearTrafficBtn_, &QPushButton::clicked, this,
          &MainWindow::clearTrafficView);
  connect(trafficTable_, &QTableWidget::itemSelectionChanged, this, [this]() {
    const auto items = trafficTable_->selectedItems();
    if (items.isEmpty()) return;
    trafficDetail_->setPlainText(
        trafficTable_->item(items.first()->row(), 0)
            ->data(Qt::UserRole)
            .toString());
  });
  return page;
}

QWidget* MainWindow::buildSettingsPage() {
  auto* page = new QWidget;
  page->setObjectName(QStringLiteral("pageRoot"));
  auto* outer = new QVBoxLayout(page);
  outer->setContentsMargins(0, 0, 0, 0);

  auto* scroll = new QScrollArea;
  scroll->setWidgetResizable(true);
  scroll->setFrameShape(QFrame::NoFrame);
  auto* content = new QWidget;
  content->setObjectName(QStringLiteral("pageRoot"));
  auto* lay = new QVBoxLayout(content);
  lay->setContentsMargins(32, 28, 32, 28);
  lay->setSpacing(12);

  auto* titleRow = new QHBoxLayout;
  auto* titleIcon = new QLabel;
  titleIcon->setFixedSize(22, 22);
  titleIcon->setPixmap(
      Icons::pixmap(QStringLiteral("settings.svg"), 22, QColor(QStringLiteral("#2563EB"))));
  titleIcon->setScaledContents(true);
  auto* title = new QLabel(QStringLiteral("设置"));
  title->setObjectName(QStringLiteral("pageTitle"));
  titleRow->addWidget(titleIcon);
  titleRow->addSpacing(8);
  titleRow->addWidget(title);
  titleRow->addStretch();
  lay->addLayout(titleRow);
  lay->addWidget(makeMuted(
      QStringLiteral("连接、身份与 Codex。路径等运行时信息也在本页查看。")));

  auto* runtimeBox = new QGroupBox(QStringLiteral("运行时信息（只读）"));
  decorateCard(runtimeBox);
  auto* runtimeForm = new QFormLayout(runtimeBox);
  runtimeWorkerLabel_ = new QLabel(QStringLiteral("—"));
  runtimePlatformLabel_ = new QLabel(QStringLiteral("—"));
  runtimeCodexLabel_ = new QLabel(QStringLiteral("—"));
  runtimeWorkerLabel_->setObjectName(QStringLiteral("runtimeValue"));
  runtimePlatformLabel_->setObjectName(QStringLiteral("runtimeValue"));
  runtimeCodexLabel_->setObjectName(QStringLiteral("runtimeValue"));
  runtimeCodexLabel_->setWordWrap(true);
  runtimeCodexLabel_->setTextInteractionFlags(Qt::TextSelectableByMouse);
  runtimeForm->addRow(QStringLiteral("Worker"), runtimeWorkerLabel_);
  runtimeForm->addRow(QStringLiteral("平台"), runtimePlatformLabel_);
  runtimeForm->addRow(QStringLiteral("Codex"), runtimeCodexLabel_);
  lay->addWidget(runtimeBox);

  auto* platformBox = new QGroupBox(QStringLiteral("平台连接"));
  decorateCard(platformBox);
  auto* platformForm = new QFormLayout(platformBox);
  hostEdit_ = new QLineEdit;
  portEdit_ = new QLineEdit;
  tokenEdit_ = new QLineEdit;
  tokenEdit_->setEchoMode(QLineEdit::Password);
  platformForm->addRow(QStringLiteral("Host"), hostEdit_);
  platformForm->addRow(QStringLiteral("Port"), portEdit_);
  platformForm->addRow(QStringLiteral("Token"), tokenEdit_);
  auto* hostHint = new QLabel(QStringLiteral("平台 TCP 地址，本机一般为 127.0.0.1"));
  hostHint->setObjectName(QStringLiteral("fieldHint"));
  platformForm->addRow(QString(), hostHint);
  lay->addWidget(platformBox);

  auto* workerBox = new QGroupBox(QStringLiteral("Worker 身份"));
  decorateCard(workerBox);
  auto* workerForm = new QFormLayout(workerBox);
  workerIdEdit_ = new QLineEdit;
  workerNameEdit_ = new QLineEdit;
  workerForm->addRow(QStringLiteral("Worker ID"), workerIdEdit_);
  workerForm->addRow(QStringLiteral("显示名称"), workerNameEdit_);
  lay->addWidget(workerBox);

  auto* codexBox = new QGroupBox(QStringLiteral("Codex"));
  decorateCard(codexBox);
  auto* codexForm = new QFormLayout(codexBox);
  modelEdit_ = new QLineEdit;
  modelEdit_->setPlaceholderText(QStringLiteral("例如 gpt-5.6-luna（可空）"));
  codexBinEdit_ = new QLineEdit;
  codexBinEdit_->setPlaceholderText(QStringLiteral("留空则自动解析本机 Codex"));
  workRootEdit_ = new QLineEdit;
  codexForm->addRow(QStringLiteral("Model"), modelEdit_);
  codexForm->addRow(QStringLiteral("CODEX_BIN"), codexBinEdit_);
  codexForm->addRow(QStringLiteral("工作目录根"), workRootEdit_);
  auto* binHint = new QLabel(
      QStringLiteral("建议使用带 code-mode-host 的桌面版 Codex 路径"));
  binHint->setObjectName(QStringLiteral("fieldHint"));
  codexForm->addRow(QString(), binHint);
  lay->addWidget(codexBox);

  auto* actions = new QHBoxLayout;
  auto* saveBtn = new QPushButton(QStringLiteral("保存并重连"));
  saveBtn->setObjectName(QStringLiteral("primaryBtn"));
  saveBtn->setCursor(Qt::PointingHandCursor);
  saveBtn->setIcon(
      Icons::icon(QStringLiteral("check-circle.svg"), 16, QColor(QStringLiteral("#FFFFFF"))));
  auto* reloadBtn = new QPushButton(QStringLiteral("重新加载"));
  reloadBtn->setObjectName(QStringLiteral("ghostBtn"));
  reloadBtn->setCursor(Qt::PointingHandCursor);
  reloadBtn->setIcon(
      Icons::icon(QStringLiteral("refresh.svg"), 16, QColor(QStringLiteral("#334155"))));
  actions->addWidget(saveBtn);
  actions->addWidget(reloadBtn);
  actions->addStretch();
  lay->addLayout(actions);

  settingsFeedback_ = makeMuted(QStringLiteral(""));
  lay->addWidget(settingsFeedback_);
  lay->addStretch();

  scroll->setWidget(content);
  outer->addWidget(scroll);

  connect(saveBtn, &QPushButton::clicked, this, [this]() {
    applyFormToSettings();
    controller_->stop();
    controller_->start();
    settingsFeedback_->setText(QStringLiteral("已保存，正在重连。"));
    refreshState();
  });
  connect(reloadBtn, &QPushButton::clicked, this, [this]() {
    loadSettingsForm();
    settingsFeedback_->setText(QStringLiteral("已重新加载本地配置。"));
  });
  return page;
}

void MainWindow::loadSettingsForm() {
  const Settings s = controller_->settings();
  hostEdit_->setText(s.platformHost);
  portEdit_->setText(QString::number(s.platformPort));
  tokenEdit_->setText(s.workerToken);
  workerIdEdit_->setText(s.workerId);
  workerNameEdit_->setText(s.workerName);
  modelEdit_->setText(s.codexModel);
  codexBinEdit_->setText(s.codexBin);
  workRootEdit_->setText(s.workRoot);
}

void MainWindow::updateEmptyStates() {
  if (monitorStack_) {
    monitorStack_->setCurrentWidget(
        progressView_->toPlainText().trimmed().isEmpty() ? monitorEmpty_
                                                         : progressView_);
  }
  if (trafficStack_) {
    trafficStack_->setCurrentIndex(trafficTable_->rowCount() == 0 ? 0 : 1);
  }
}

void MainWindow::refreshState() {
  const bool connected = controller_->connected();
  const bool registered = controller_->registered();
  const bool busy = controller_->busy();
  const Settings s = controller_->settings();
  const QString runId = controller_->currentRunId();

  const QColor green(QStringLiteral("#047857"));
  const QColor orange(QStringLiteral("#C2410C"));
  const QColor red(QStringLiteral("#B91C1C"));
  const QColor slate(QStringLiteral("#64748B"));

  if (registered) {
    sidebarLiveDot_->setStyleSheet(
        QStringLiteral("background:#34D399;border-radius:5px;"));
    sidebarLiveText_->setText(QStringLiteral("已注册 · 在线"));
  } else if (connected) {
    sidebarLiveDot_->setStyleSheet(
        QStringLiteral("background:#FBBF24;border-radius:5px;"));
    sidebarLiveText_->setText(QStringLiteral("已连接 · 注册中"));
  } else {
    sidebarLiveDot_->setStyleSheet(
        QStringLiteral("background:#94A3B8;border-radius:5px;"));
    sidebarLiveText_->setText(QStringLiteral("离线"));
  }

  if (!connected) {
    statusHeadline_->setText(QStringLiteral("尚未连接平台"));
    statusDetail_->setText(
        QStringLiteral("请到「设置」检查 Host / Port / Token，然后重新连接。"));
    setChip(connChip_, QStringLiteral("chipBad"), QStringLiteral("未连接"),
            QStringLiteral("x-circle.svg"), red);
    primaryActionBtn_->setText(QStringLiteral("去设置"));
    primaryActionBtn_->setIcon(
        Icons::icon(QStringLiteral("settings.svg"), 16, QColor(QStringLiteral("#FFFFFF"))));
  } else if (!registered) {
    statusHeadline_->setText(QStringLiteral("已连接，等待注册"));
    statusDetail_->setText(QStringLiteral("正在向平台完成 Worker 注册…"));
    setChip(connChip_, QStringLiteral("chipWarn"), QStringLiteral("注册中"),
            QStringLiteral("alert-circle.svg"), orange);
    primaryActionBtn_->setText(QStringLiteral("查看通信流水"));
    primaryActionBtn_->setIcon(
        Icons::icon(QStringLiteral("traffic.svg"), 16, QColor(QStringLiteral("#FFFFFF"))));
  } else if (busy) {
    statusHeadline_->setText(QStringLiteral("正在执行任务"));
    statusDetail_->setText(
        QStringLiteral("可在「任务监控」查看进度，在「通信流水」核对报文。"));
    setChip(connChip_, QStringLiteral("chipOk"), QStringLiteral("已注册"),
            QStringLiteral("link.svg"), green);
    primaryActionBtn_->setText(QStringLiteral("查看任务进度"));
    primaryActionBtn_->setIcon(
        Icons::icon(QStringLiteral("monitor.svg"), 16, QColor(QStringLiteral("#FFFFFF"))));
  } else {
    statusHeadline_->setText(QStringLiteral("Worker 已就绪"));
    statusDetail_->setText(
        QStringLiteral("等待平台下发任务。配置与 Codex 路径请在「设置」中管理。"));
    setChip(connChip_, QStringLiteral("chipOk"), QStringLiteral("已注册"),
            QStringLiteral("check-circle.svg"), green);
    primaryActionBtn_->setText(QStringLiteral("查看任务监控"));
    primaryActionBtn_->setIcon(
        Icons::icon(QStringLiteral("monitor.svg"), 16, QColor(QStringLiteral("#FFFFFF"))));
  }

  if (busy) {
    setChip(busyChip_, QStringLiteral("chipWarn"), QStringLiteral("忙碌"),
            QStringLiteral("activity.svg"), orange);
  } else {
    setChip(busyChip_, QStringLiteral("chipOk"), QStringLiteral("空闲"),
            QStringLiteral("check-circle.svg"), green);
  }

  if (runId.isEmpty()) {
    setChip(runChip_, QStringLiteral("chipNeutral"), QStringLiteral("无任务"),
            QStringLiteral("circle.svg"), slate);
    monitorRunLabel_->setText(QStringLiteral("当前无任务"));
  } else {
    setChip(runChip_, QStringLiteral("chipWarn"), QStringLiteral("执行中"),
            QStringLiteral("activity.svg"), orange);
    monitorRunLabel_->setText(QStringLiteral("Run：%1").arg(runId));
  }

  runtimeWorkerLabel_->setText(s.workerName.isEmpty() ? s.workerId : s.workerName);
  runtimePlatformLabel_->setText(
      QStringLiteral("%1:%2").arg(s.platformHost).arg(s.platformPort));
  const QString bin = controller_->codexBin();
  runtimeCodexLabel_->setText(bin.isEmpty() ? QStringLiteral("（尚未解析）")
                                            : bin);

  updateEmptyStates();

  primaryActionBtn_->disconnect();
  connect(primaryActionBtn_, &QPushButton::clicked, this,
          [this, connected, busy, registered]() {
            if (!connected) {
              navList_->setCurrentRow(3);
            } else if (busy) {
              navList_->setCurrentRow(1);
            } else if (!registered) {
              navList_->setCurrentRow(2);
            } else {
              navList_->setCurrentRow(1);
            }
          });
}

void MainWindow::applyFormToSettings() {
  Settings s = controller_->settings();
  s.platformHost = hostEdit_->text().trimmed();
  s.platformPort = portEdit_->text().trimmed().toInt();
  s.workerToken = tokenEdit_->text().trimmed();
  s.workerId = workerIdEdit_->text().trimmed();
  s.workerName = workerNameEdit_->text().trimmed();
  if (s.workerName.isEmpty()) s.workerName = s.workerId;
  s.codexModel = modelEdit_->text().trimmed();
  s.codexBin = codexBinEdit_->text().trimmed();
  s.workRoot = workRootEdit_->text().trimmed();
  if (s.platformHost.isEmpty() || s.platformPort <= 0 || s.workerId.isEmpty()) {
    QMessageBox::warning(this, QStringLiteral("配置无效"),
                         QStringLiteral("Host / Port / Worker ID 不能为空"));
    return;
  }
  controller_->applySettings(s);
}

void MainWindow::appendTraffic(const QString& direction, const QString& type,
                               const QJsonObject& payload) {
  const int row = trafficTable_->rowCount();
  trafficTable_->insertRow(row);
  auto* dirItem = new QTableWidgetItem(direction);
  if (direction == QStringLiteral("in")) {
    dirItem->setIcon(
        Icons::icon(QStringLiteral("link.svg"), 14, QColor(QStringLiteral("#047857"))));
  } else if (direction == QStringLiteral("out")) {
    dirItem->setIcon(
        Icons::icon(QStringLiteral("spark.svg"), 14, QColor(QStringLiteral("#2563EB"))));
  } else {
    dirItem->setIcon(
        Icons::icon(QStringLiteral("circle.svg"), 14, QColor(QStringLiteral("#64748B"))));
  }
  dirItem->setData(
      Qt::UserRole,
      QString::fromUtf8(QJsonDocument(payload).toJson(QJsonDocument::Indented)));
  trafficTable_->setItem(row, 0, dirItem);
  trafficTable_->setItem(row, 1, new QTableWidgetItem(type));
  trafficTable_->setItem(
      row, 2,
      new QTableWidgetItem(QString::fromUtf8(
          QJsonDocument(payload).toJson(QJsonDocument::Compact).left(120))));
  if (trafficTable_->rowCount() > 500) trafficTable_->removeRow(0);
  trafficTable_->scrollToBottom();
  updateEmptyStates();
}

void MainWindow::appendProgress(const QString& line) {
  progressView_->appendPlainText(line);
  updateEmptyStates();
}

void MainWindow::clearTrafficView() {
  trafficTable_->setRowCount(0);
  trafficDetail_->clear();
  updateEmptyStates();
}
