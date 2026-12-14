#pragma once

#include <QFrame>

class TechSidebar : public QFrame {
  Q_OBJECT
 public:
  explicit TechSidebar(QWidget* parent = nullptr);

 protected:
  void paintEvent(QPaintEvent* event) override;
};
