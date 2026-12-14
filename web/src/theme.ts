import type { ThemeConfig } from "antd";
export const consoleTheme: ThemeConfig = {
  token: {
    colorPrimary: "#2458d3",
    colorInfo: "#2458d3",
    colorSuccess: "#167653",
    colorWarning: "#a96308",
    colorError: "#c53440",
    colorText: "#18263c",
    colorTextSecondary: "#59677c",
    colorBorder: "#d8dfe9",
    colorBorderSecondary: "#e8edf3",
    colorBgLayout: "#f4f6fa",
    colorBgContainer: "#ffffff",
    borderRadius: 6,
    borderRadiusLG: 10,
    fontFamily: '"Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    fontSize: 14,
    controlHeight: 38,
    boxShadowSecondary: "0 8px 32px rgba(24,38,60,.12)",
  },
  components: {
    Card: { paddingLG: 24 },
    Button: { primaryShadow: "none" },
    Table: {
      headerBg: "#f7f9fc",
      headerColor: "#59677c",
      cellPaddingBlock: 15,
    },
    Menu: { itemSelectedBg: "#edf2ff" },
    Tabs: { titleFontSize: 14 },
  },
};
