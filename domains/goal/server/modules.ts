export type RequirementModuleKey =
  | "perf"
  | "power"
  | "stability"
  | "app"
  | "input"
  | "display"
  | "connectivity"
  | "compat"
  | "security"
  | "project_custom"
  | "uncategorized";

export type RequirementModule = {
  /** 工厂内唯一；默认种子为 RequirementModuleKey，也可扩展自定义 key */
  key: string;
  name: string;
  description: string;
  /** 一级域：左侧树父节点 */
  domain: string;
  domainKey: string;
};

/** 操作系统需求按功能模块分层（左侧导航） */
export const REQUIREMENT_MODULES: RequirementModule[] = [
  {
    key: "perf",
    name: "性能优化",
    description: "流畅度、启动速度、内存占用、卡顿掉帧",
    domain: "系统底座",
    domainKey: "system",
  },
  {
    key: "power",
    name: "功耗与散热",
    description: "续航、待机功耗、充电与温控",
    domain: "系统底座",
    domainKey: "system",
  },
  {
    key: "stability",
    name: "系统稳定性",
    description: "死机、重启、异常恢复、可靠性",
    domain: "系统底座",
    domainKey: "system",
  },
  {
    key: "app",
    name: "应用优化",
    description:
      "基础应用/系统应用/预装应用与三方应用的体验、交互、安装更新与资源占用",
    domain: "体验能力",
    domainKey: "experience",
  },
  {
    key: "input",
    name: "外设与输入",
    description: "触控、键盘、触控板、扫码、NFC、外设协同",
    domain: "体验能力",
    domainKey: "experience",
  },
  {
    key: "display",
    name: "显示与多媒体",
    description: "显示、投屏、音视频、摄像头",
    domain: "体验能力",
    domainKey: "experience",
  },
  {
    key: "connectivity",
    name: "网络与连接",
    description: "Wi-Fi、蓝牙、蜂窝、近场传输",
    domain: "体验能力",
    domainKey: "experience",
  },
  {
    key: "compat",
    name: "兼容性与适配",
    description: "机型、模组、行业场景与版本适配",
    domain: "工程适配",
    domainKey: "engineering",
  },
  {
    key: "security",
    name: "安全与权限",
    description: "权限、加密、设备管控与合规",
    domain: "工程适配",
    domainKey: "engineering",
  },
  {
    key: "project_custom",
    name: "项目定制",
    description: "面向具体客户/项目的定制需求、交付差异与专项改造",
    domain: "项目交付",
    domainKey: "delivery",
  },
  {
    key: "uncategorized",
    name: "未分类",
    description: "尚未归入具体功能模块",
    domain: "其他",
    domainKey: "other",
  },
];

const MODULE_MAP = new Map(REQUIREMENT_MODULES.map((m) => [m.key, m]));

export function isRequirementModuleKey(value: unknown): value is RequirementModuleKey {
  return typeof value === "string" && MODULE_MAP.has(value as RequirementModuleKey);
}

export function getRequirementModule(key: string | null | undefined): RequirementModule {
  if (key && MODULE_MAP.has(key as RequirementModuleKey)) {
    return MODULE_MAP.get(key as RequirementModuleKey)!;
  }
  return MODULE_MAP.get("uncategorized")!;
}

/** 根据标题/正文关键词粗分模块，用于历史数据回填 */
export function inferModuleKey(title: string, content = ""): RequirementModuleKey {
  const text = `${title}\n${content}`.toLowerCase();

  const rules: Array<{ key: RequirementModuleKey; words: string[] }> = [
    {
      key: "project_custom",
      words: ["项目定制", "客户定制", "定制需求", "项目交付", "专项改造", "定制化"],
    },
    { key: "perf", words: ["性能", "卡顿", "流畅", "掉帧", "内存", "cpu", "启动慢"] },
    { key: "power", words: ["功耗", "续航", "发热", "散热", "待机", "耗电"] },
    { key: "stability", words: ["死机", "重启", "崩溃", "稳定性", "anr", "异常退出"] },
    {
      key: "app",
      words: [
        "应用优化",
        "应用体验",
        "基础应用",
        "系统应用",
        "预装",
        "三方应用",
        "应用安装",
        "桌面",
        "设置应用",
      ],
    },
    {
      key: "input",
      words: ["断触", "触控", "键盘", "触控板", "输入", "扫码", "nfc", "外设", "语音收音", "收音"],
    },
    {
      key: "display",
      words: ["投屏", "显示", "旋转", "摄像头", "前摄", "多媒体", "音视频", "回放"],
    },
    { key: "connectivity", words: ["蓝牙", "wifi", "wi-fi", "网络", "蜂窝", "连接"] },
    { key: "compat", words: ["兼容", "适配", "模组", "机型", "版本适配"] },
    { key: "security", words: ["权限", "安全", "加密", "mdm", "管控"] },
  ];

  for (const rule of rules) {
    if (rule.words.some((w) => text.includes(w.toLowerCase()))) {
      return rule.key;
    }
  }
  return "uncategorized";
}
