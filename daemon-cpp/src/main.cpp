#include "app/Icons.h"
#include "app/MainWindow.h"
#include "app/WorkerController.h"

#include <QApplication>
#include <QIcon>

int main(int argc, char* argv[]) {
  QApplication app(argc, argv);
  QApplication::setApplicationName(QStringLiteral("OH Agent"));
  QApplication::setApplicationDisplayName(QStringLiteral("OH Agent · 远端 Worker"));
  QApplication::setOrganizationName(QStringLiteral("oh-server-ma"));

  QIcon appIcon;
  appIcon.addPixmap(Icons::pixmap(QStringLiteral("app.svg"), 16));
  appIcon.addPixmap(Icons::pixmap(QStringLiteral("app.svg"), 32));
  appIcon.addPixmap(Icons::pixmap(QStringLiteral("app.svg"), 64));
  app.setWindowIcon(appIcon);

  WorkerController controller;
  MainWindow window(&controller);
  window.show();
  controller.start();
  return app.exec();
}
