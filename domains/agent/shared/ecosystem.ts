export const ecosystemPhases = [
  { id: "planning", label: "规划与方案", roles: ["产品策划", "体验设计", "鸿蒙解决方案"] },
  { id: "development", label: "适配与开发", roles: ["驱动适配", "框架开发", "应用开发", "研发执行"] },
  { id: "validation", label: "验证与认证", roles: ["质量工程", "XTS 认证"] },
  { id: "delivery", label: "发布与运营", roles: ["构建运维", "版本发布", "生态运营与反馈"] },
  { id: "growth", label: "生态与市场", roles: ["鸿蒙生态共建", "市场营销"] },
] as const;

export function ecosystemPhase(role: string): string {
  return ecosystemPhases.find(phase => phase.roles.some(name => name === role))?.id ?? "other";
}
