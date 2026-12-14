#pragma once

#include <QColor>
#include <QIcon>
#include <QPixmap>
#include <QString>

namespace Icons {

QPixmap pixmap(const QString& resourceName, int size = 20,
               const QColor& tint = QColor());
QIcon icon(const QString& resourceName, int size = 20,
           const QColor& tint = QColor());

}  // namespace Icons
