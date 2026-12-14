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
  /** 工厂内唯一；默认种子为 RequirementModuleKey */
  key: string;
  name: string;
  description: string;
  domain: string;
  domainKey: string;
};

/** 与后端 modules.ts 保持一致的默认目录（接口失败时兜底） */
export const DEFAULT_REQUIREMENT_MODULES: RequirementModule[] = [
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

export function getModuleMeta(
  modules: RequirementModule[],
  key?: string | null,
): RequirementModule {
  return (
    modules.find((m) => m.key === key) ||
    modules.find((m) => m.key === "uncategorized") ||
    DEFAULT_REQUIREMENT_MODULES[DEFAULT_REQUIREMENT_MODULES.length - 1]
  );
}

export function buildModuleSelectOptions(modules: RequirementModule[]) {
  const groups = new Map<string, RequirementModule[]>();
  for (const m of modules) {
    const list = groups.get(m.domain) || [];
    list.push(m);
    groups.set(m.domain, list);
  }
  return Array.from(groups.entries()).map(([domain, items]) => ({
    label: domain,
    options: items.map((m) => ({
      value: m.key,
      label: m.name,
      title: m.description,
    })),
  }));
}
