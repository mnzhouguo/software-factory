#include "app/WindowChrome.h"

#include "app/Icons.h"

#include <QIcon>
#include <QWidget>

#ifdef Q_OS_WIN
#  include <windows.h>
#  include <dwmapi.h>
#endif

namespace WindowChrome {

void apply(QWidget* window) {
  if (!window) return;

  QIcon icon;
  icon.addPixmap(Icons::pixmap(QStringLiteral("app.svg"), 16));
  icon.addPixmap(Icons::pixmap(QStringLiteral("app.svg"), 24));
  icon.addPixmap(Icons::pixmap(QStringLiteral("app.svg"), 32));
  icon.addPixmap(Icons::pixmap(QStringLiteral("app.svg"), 48));
  icon.addPixmap(Icons::pixmap(QStringLiteral("app.svg"), 64));
  window->setWindowIcon(icon);

#ifdef Q_OS_WIN
  const HWND hwnd = reinterpret_cast<HWND>(window->winId());
  if (!hwnd) return;
  BOOL dark = TRUE;
  // 20: DWMWA_USE_IMMERSIVE_DARK_MODE (Win10 1903+)
  DwmSetWindowAttribute(hwnd, 20, &dark, sizeof(dark));
  // 19: older builds
  DwmSetWindowAttribute(hwnd, 19, &dark, sizeof(dark));

  // Prefer dark caption color when supported (Win11).
  const COLORREF caption = RGB(0x14, 0x28, 0x44);
  DwmSetWindowAttribute(hwnd, 35 /* DWMWA_CAPTION_COLOR */, &caption,
                        sizeof(caption));
  const COLORREF text = RGB(0xF8, 0xFA, 0xFC);
  DwmSetWindowAttribute(hwnd, 36 /* DWMWA_TEXT_COLOR */, &text, sizeof(text));
  const COLORREF border = RGB(0x1E, 0x3A, 0x5F);
  DwmSetWindowAttribute(hwnd, 34 /* DWMWA_BORDER_COLOR */, &border,
                        sizeof(border));
#else
  Q_UNUSED(window);
#endif
}

}  // namespace WindowChrome
