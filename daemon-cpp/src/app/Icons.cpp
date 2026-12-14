#include "app/Icons.h"

#include <QPainter>
#include <QSvgRenderer>

namespace Icons {

QPixmap pixmap(const QString& resourceName, int size, const QColor& tint) {
  const QString path = QStringLiteral(":/icons/%1").arg(resourceName);
  QSvgRenderer renderer(path);
  if (!renderer.isValid()) {
    QPixmap empty(size, size);
    empty.fill(Qt::transparent);
    return empty;
  }

  QPixmap pm(size, size);
  pm.fill(Qt::transparent);
  {
    QPainter painter(&pm);
    painter.setRenderHint(QPainter::Antialiasing, true);
    renderer.render(&painter);
  }

  if (tint.isValid()) {
    QPixmap tinted(size, size);
    tinted.fill(Qt::transparent);
    QPainter painter(&tinted);
    painter.setRenderHint(QPainter::Antialiasing, true);
    painter.drawPixmap(0, 0, pm);
    painter.setCompositionMode(QPainter::CompositionMode_SourceIn);
    painter.fillRect(tinted.rect(), tint);
    return tinted;
  }
  return pm;
}

QIcon icon(const QString& resourceName, int size, const QColor& tint) {
  return QIcon(pixmap(resourceName, size, tint));
}

}  // namespace Icons
