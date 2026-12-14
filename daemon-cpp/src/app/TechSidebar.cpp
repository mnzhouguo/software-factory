#include "app/TechSidebar.h"

#include <QLinearGradient>
#include <QPainter>
#include <QPainterPath>
#include <QPaintEvent>
#include <QtMath>

namespace {

// Hand-authored cubic Bezier ribbons — irregular, organic, not periodic waves.
QPainterPath abstractStroke(qreal w, qreal h, int variant) {
  QPainterPath path;
  switch (variant) {
    case 0:
      path.moveTo(-w * 0.15, h * 0.08);
      path.cubicTo(w * 0.25, h * 0.02, w * 0.35, h * 0.28, w * 0.55, h * 0.18);
      path.cubicTo(w * 0.78, h * 0.06, w * 0.92, h * 0.32, w * 1.18, h * 0.22);
      break;
    case 1:
      path.moveTo(-w * 0.2, h * 0.32);
      path.cubicTo(w * 0.12, h * 0.48, w * 0.28, h * 0.12, w * 0.48, h * 0.36);
      path.cubicTo(w * 0.68, h * 0.58, w * 0.82, h * 0.18, w * 1.15, h * 0.42);
      break;
    case 2:
      path.moveTo(-w * 0.1, h * 0.55);
      path.cubicTo(w * 0.18, h * 0.38, w * 0.32, h * 0.72, w * 0.52, h * 0.50);
      path.cubicTo(w * 0.72, h * 0.28, w * 0.88, h * 0.68, w * 1.2, h * 0.58);
      break;
    case 3:
      path.moveTo(-w * 0.18, h * 0.72);
      path.cubicTo(w * 0.08, h * 0.88, w * 0.30, h * 0.58, w * 0.46, h * 0.78);
      path.cubicTo(w * 0.64, h * 0.98, w * 0.86, h * 0.62, w * 1.16, h * 0.84);
      break;
    case 4:
      path.moveTo(-w * 0.12, h * 0.92);
      path.cubicTo(w * 0.22, h * 0.78, w * 0.40, h * 1.05, w * 0.62, h * 0.86);
      path.cubicTo(w * 0.84, h * 0.68, w * 0.95, h * 0.98, w * 1.18, h * 0.90);
      break;
    case 5:  // vertical-ish sweep
      path.moveTo(w * 0.08, -h * 0.05);
      path.cubicTo(w * 0.42, h * 0.18, w * -0.05, h * 0.42, w * 0.35, h * 0.58);
      path.cubicTo(w * 0.72, h * 0.74, w * 0.15, h * 0.88, w * 0.48, h * 1.08);
      break;
    case 6:  // crossing diagonal
      path.moveTo(w * 1.1, h * 0.05);
      path.cubicTo(w * 0.70, h * 0.22, w * 0.90, h * 0.48, w * 0.45, h * 0.62);
      path.cubicTo(w * 0.10, h * 0.74, w * 0.35, h * 0.92, -w * 0.1, h * 1.05);
      break;
    default:
      path.moveTo(-w * 0.1, h * 0.40);
      path.cubicTo(w * 0.30, h * 0.20, w * 0.40, h * 0.65, w * 0.75, h * 0.45);
      path.cubicTo(w * 0.95, h * 0.32, w * 1.05, h * 0.55, w * 1.2, h * 0.48);
      break;
  }
  return path;
}

QPainterPath softBlob(qreal w, qreal h, int variant) {
  QPainterPath path;
  if (variant == 0) {
    path.moveTo(w * 0.05, h * 0.15);
    path.cubicTo(w * 0.45, h * 0.02, w * 0.70, h * 0.28, w * 0.40, h * 0.42);
    path.cubicTo(w * 0.10, h * 0.55, w * -0.15, h * 0.32, w * 0.05, h * 0.15);
  } else if (variant == 1) {
    path.moveTo(w * 0.55, h * 0.58);
    path.cubicTo(w * 1.05, h * 0.48, w * 1.15, h * 0.85, w * 0.70, h * 0.92);
    path.cubicTo(w * 0.30, h * 0.98, w * 0.20, h * 0.68, w * 0.55, h * 0.58);
  } else {
    path.moveTo(w * 0.15, h * 0.70);
    path.cubicTo(w * 0.50, h * 0.55, w * 0.65, h * 0.95, w * 0.30, h * 1.05);
    path.cubicTo(w * -0.05, h * 1.12, w * -0.10, h * 0.82, w * 0.15, h * 0.70);
  }
  path.closeSubpath();
  return path;
}

void drawFlow(QPainter& p, const QPainterPath& path, const QColor& color,
              qreal width) {
  p.setBrush(Qt::NoBrush);
  p.setPen(QPen(color, width, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
  p.drawPath(path);
}

}  // namespace

TechSidebar::TechSidebar(QWidget* parent) : QFrame(parent) {
  setObjectName(QStringLiteral("sidebar"));
  setAttribute(Qt::WA_OpaquePaintEvent, true);
}

void TechSidebar::paintEvent(QPaintEvent* event) {
  Q_UNUSED(event);
  QPainter p(this);
  p.setRenderHint(QPainter::Antialiasing, true);

  const qreal w = width();
  const qreal h = height();
  constexpr qreal kRadius = 18.0;

  QPainterPath clip;
  clip.addRoundedRect(QRectF(rect()).adjusted(0.5, 0.5, -0.5, -0.5), kRadius,
                      kRadius);
  p.setClipPath(clip);

  QLinearGradient base(0, 0, w * 0.55, h);
  base.setColorAt(0.0, QColor(0x0A, 0x16, 0x28));
  base.setColorAt(0.45, QColor(0x12, 0x2A, 0x48));
  base.setColorAt(1.0, QColor(0x08, 0x11, 0x1F));
  p.fillRect(rect(), base);

  QRadialGradient bloom(w * 0.15, h * 0.12, qMax(w, h) * 1.15);
  bloom.setColorAt(0.0, QColor(56, 189, 248, 42));
  bloom.setColorAt(0.45, QColor(37, 99, 235, 18));
  bloom.setColorAt(1.0, QColor(37, 99, 235, 0));
  p.fillRect(rect(), bloom);

  QRadialGradient bloom2(w * 0.9, h * 0.82, w * 1.4);
  bloom2.setColorAt(0.0, QColor(99, 102, 241, 22));
  bloom2.setColorAt(1.0, QColor(99, 102, 241, 0));
  p.fillRect(rect(), bloom2);

  // Soft abstract ink blobs under the strokes.
  p.setPen(Qt::NoPen);
  p.setBrush(QColor(56, 189, 248, 14));
  p.drawPath(softBlob(w, h, 0));
  p.setBrush(QColor(99, 102, 241, 12));
  p.drawPath(softBlob(w, h, 1));
  p.setBrush(QColor(14, 165, 233, 10));
  p.drawPath(softBlob(w, h, 2));

  // Irregular Bezier contour lines — each path has its own shape.
  drawFlow(p, abstractStroke(w, h, 0), QColor(186, 230, 253, 36), 1.3);
  drawFlow(p, abstractStroke(w, h, 1), QColor(125, 211, 252, 48), 1.8);
  drawFlow(p, abstractStroke(w, h, 2), QColor(56, 189, 248, 58), 2.2);
  drawFlow(p, abstractStroke(w, h, 3), QColor(147, 197, 253, 32), 1.4);
  drawFlow(p, abstractStroke(w, h, 4), QColor(165, 243, 252, 26), 1.2);
  drawFlow(p, abstractStroke(w, h, 5), QColor(96, 165, 250, 28), 1.5);
  drawFlow(p, abstractStroke(w, h, 6), QColor(129, 140, 248, 30), 1.6);
  drawFlow(p, abstractStroke(w, h, 7), QColor(56, 189, 248, 22), 1.1);

  // A faint offset twin on the main stroke for depth.
  {
    QPainterPath twin = abstractStroke(w, h, 2);
    QTransform shift;
    shift.translate(w * 0.03, h * 0.025);
    twin = shift.map(twin);
    drawFlow(p, twin, QColor(186, 230, 253, 18), 1.0);
  }

  QLinearGradient vignette(0, 0, 0, h);
  vignette.setColorAt(0.0, QColor(0, 0, 0, 28));
  vignette.setColorAt(0.15, QColor(0, 0, 0, 0));
  vignette.setColorAt(0.85, QColor(0, 0, 0, 0));
  vignette.setColorAt(1.0, QColor(0, 0, 0, 55));
  p.fillRect(rect(), vignette);

  // Soft outline so the rounded panel reads against the window chrome.
  p.setClipping(false);
  p.setBrush(Qt::NoBrush);
  p.setPen(QPen(QColor(125, 211, 252, 48), 1.2));
  p.drawPath(clip);
}
