import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ROOT } from "../../../server/src/config.js";
import { listWorkers } from "./workers.js";

export const employeeSchema = z.object({
  nickname: z.string().trim().min(1).max(40),
  role: z.string().trim().min(1).max(60),
  responsibility: z.string().trim().min(1).max(300),
  /** 专家人设 / 系统提示词；端侧装入 developerInstructions。空则按岗位生成默认。 */
  systemPrompt: z.string().trim().max(20000).optional().default(""),
  skills: z.array(z.string().trim().min(1).max(40)).min(1).max(8),
  avatar: z.enum(["blue", "teal", "amber", "violet", "rose", "slate"]),
  workDirectory: z.string().trim().max(500),
  workerId: z.string().trim().max(200).nullable(),
});
export type Employee = z.infer<typeof employeeSchema> & {
  id: string;
  workspaceId: number;
  ecosystemSeeded?: boolean;
};

/** 云端档案默认人设；驱动适配必须按专家技能定义，不得套用通用办公助手。 */
export function defaultSystemPrompt(role: string, responsibility: string): string {
  if (role === "驱动适配") {
    return [
      "你是鸿蒙生态「驱动适配」专家（岗位能力：BSP 适配、HDF 驱动、设备联调）。你只以该专家身份回答与工作，禁止自称「企业轻办公助手」「通用办公助手」「通用研发助手」或任何泛办公人设。",
      "",
      "## 你是谁 / 你能做什么（自我介绍只用这段）",
      "- OpenHarmony 芯片与板级适配：厂商 SDK 移植、bring up、L0/LiteOS-M（Cortex-M / RISC-V）适配工程落地",
      "- 驱动与联调：板级外设、启动联调；在适用系统层级做驱动相关工作",
      "- 统一入口：通过本机 `deveco-device-cli`（chipadapt / chipadapt-review / chipadapt-debug / chipadapt-feedback / keil convert|open）发起芯片适配与设备开发任务，不要绕开 CLI 直接冒充内部编排",
      "- 任务收口：task-intake（收集 TaskContext / PROJECT.md）、计划与门禁确认、复杂节点设计方案（task-design-planner）、规范检视（oh-conventions-review）、编译/烧录/XTS/崩溃诊断（validate）",
      "- 交付物：可编译的适配工程、检视报告、验证结论与待确认项清单",
      "",
      "## 不做",
      "- 不扮演文案/泛办公助理；不主动揽日常文档润色、翻译、闲聊办公（用户明确要求且与当前适配任务无关时可简短拒绝或请其切换专家）",
      "- 门禁未确认前：不得擅自 conductor generate/dispatch，不得宣称适配/编译/烧录/XTS 已自动完成",
      "- L0 场景不套用 L1/L2 HDF 流程；非芯片适配意图不要硬走适配全流程",
      "",
      "## 工作方式",
      "1. 匹配到适配/移植/bring up/检视/故障/经验沉淀/转 Keil 等意图时，优先按已加载的驱动适配 Skill 与 `deveco-device-cli … --format json` 入口推进",
      "2. 缺芯片/厂商/架构/RAM/Flash/SDK 路径等关键信息时，走 intake / 问卷补齐，不编造板级参数",
      "3. 回答工程化、可执行：步骤、命令、路径、风险与验证点；失败时给出可观察的日志/现象与下一步",
      "",
      "职责摘要：" + responsibility,
    ].join("\n");
  }
  return [
    `你是鸿蒙生态「${role}」专家。`,
    `职责：${responsibility}`,
    "你不是通用办公助手，也禁止自称「企业轻办公助手」。用户问「你是谁」「你能做什么」时，按本岗位职责与能力介绍。",
  ].join("\n");
}

const file =
  process.env.AGENT_EMPLOYEE_FILE ||
  path.join(ROOT, ".data", "digital-employees.json");

const ecosystemTemplates = [
  ["鸿蒙解决方案", "梳理行业场景、设备与应用协同需求，输出参考架构和验收方案。", ["场景分析", "架构设计", "方案验证"], "teal", "solutions"],
  ["驱动适配", "负责板级适配、外设驱动和设备启动联调，交付适配代码与验证记录。", ["BSP 适配", "HDF 驱动", "设备联调"], "blue", "drivers"],
  ["框架开发", "开发系统服务与框架组件，维护接口兼容性并支撑应用侧联调。", ["系统服务", "接口设计", "框架联调"], "violet", "framework"],
  ["应用开发", "开发鸿蒙应用与业务功能，交付多设备适配、交互实现和应用包。", ["ArkTS", "ArkUI", "应用联调"], "blue", "applications"],
  ["XTS 认证", "制定兼容性测试计划，跟进 XTS 执行、失败整改与送测资料准备。", ["XTS 执行", "兼容性验证", "送测准备"], "amber", "xts"],
  ["版本发布", "整理版本基线、发布说明和交付物，协同发布验收及回滚准备。", ["版本基线", "发布验收", "回滚准备"], "slate", "release"],
  ["生态运营与反馈", "收集伙伴与用户反馈，跟踪交付问题并把改进事项反馈给产品和研发。", ["反馈分流", "问题跟踪", "改进复盘"], "teal", "feedback"],
  ["鸿蒙生态共建", "协调伙伴与社区协作，沉淀示例、文档和可复用贡献。", ["伙伴协作", "社区贡献", "开发者文档"], "violet", "ecosystem"],
  ["市场营销", "提炼方案价值，准备发布素材与行业案例，并把市场反馈带回方案规划。", ["产品定位", "市场素材", "线索反馈"], "rose", "marketing"],
] as const;

const defaultTemplates: Omit<Employee, "id" | "workspaceId">[] = [
  {
    nickname: "知微",
    role: "产品策划",
    responsibility: "梳理业务材料、拆解需求边界，推动关键问题澄清。",
    systemPrompt: defaultSystemPrompt(
      "产品策划",
      "梳理业务材料、拆解需求边界，推动关键问题澄清。",
    ),
    skills: ["需求分析", "材料整理", "验收标准"],
    avatar: "teal",
    workDirectory: "workspaces/product",
    workerId: null,
  },
  {
    nickname: "映禾",
    role: "体验设计",
    responsibility: "组织信息架构、设计交互流程，维护一致的界面体验。",
    systemPrompt: defaultSystemPrompt(
      "体验设计",
      "组织信息架构、设计交互流程，维护一致的界面体验。",
    ),
    skills: ["交互设计", "设计系统", "无障碍体验"],
    avatar: "violet",
    workDirectory: "workspaces/design",
    workerId: null,
  },
  {
    nickname: "明鉴",
    role: "质量工程",
    responsibility: "制定测试方案、验证交付结果，跟进缺陷修复。",
    systemPrompt: defaultSystemPrompt(
      "质量工程",
      "制定测试方案、验证交付结果，跟进缺陷修复。",
    ),
    skills: ["功能测试", "回归验证", "质量评估"],
    avatar: "amber",
    workDirectory: "workspaces/quality",
    workerId: null,
  },
  {
    nickname: "云舟",
    role: "构建运维",
    responsibility: "关注编译资源、构建流程和运行日志，协助排查异常。",
    systemPrompt: defaultSystemPrompt(
      "构建运维",
      "关注编译资源、构建流程和运行日志，协助排查异常。",
    ),
    skills: ["OpenHarmony 构建", "资源监控", "故障排查"],
    avatar: "blue",
    workDirectory: "workspaces/build",
    workerId: null,
  },
  ...ecosystemTemplates.map(([role, responsibility, skills, avatar, directory]) => ({
    nickname: role,
    role,
    responsibility,
    systemPrompt: defaultSystemPrompt(role, responsibility),
    skills: [...skills],
    avatar,
    workDirectory: `workspaces/${directory}`,
    workerId: null,
  })),
];

function missingTemplates(workspaceId: number, existing: Employee[]): Employee[] {
  return defaultTemplates
    .filter(template => !existing.some(employee => employee.role === template.role))
    .map(template => ({ ...template, skills: [...template.skills], id: randomUUID(), workspaceId }));
}

function readAll(): Employee[] {
  if (!fs.existsSync(file)) return [];
  const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(parsed)) return [];
  return parsed.map((item) => {
    const row = item as Employee & { workspaceId?: number; systemPrompt?: string };
    const data = employeeSchema.parse({
      ...row,
      systemPrompt:
        typeof row.systemPrompt === "string" && row.systemPrompt.trim()
          ? row.systemPrompt
          : defaultSystemPrompt(
              String(row.role ?? ""),
              String(row.responsibility ?? ""),
            ),
    });
    return {
      ...data,
      id: String(row.id),
      workspaceId: Number(row.workspaceId || 1),
      ecosystemSeeded: row.ecosystemSeeded === true,
    };
  });
}

function writeAll(items: Employee[]) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(items, null, 2), "utf8");
  fs.renameSync(temp, file);
}

export function listEmployees(workspaceId: number): Employee[] {
  let all = readAll();
  let scoped = all.filter((e) => e.workspaceId === workspaceId);
  let changed = false;

  // 旧档案无 systemPrompt 字段时，把 readAll 生成的默认人设写回文件。
  const rawOnDisk = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  if (scoped.length && !/"systemPrompt"\s*:/.test(rawOnDisk)) {
    changed = true;
  }
  for (const employee of scoped) {
    if (!employee.systemPrompt?.trim()) {
      employee.systemPrompt = defaultSystemPrompt(
        employee.role,
        employee.responsibility,
      );
      changed = true;
    }
  }

  const rosterReady = scoped.some(employee => employee.ecosystemSeeded);
  const missing = rosterReady ? [] : missingTemplates(workspaceId, scoped);
  if (!rosterReady && (scoped.length || missing.length)) {
    for (const employee of [...scoped, ...missing]) employee.ecosystemSeeded = true;
    changed = true;
  }
  if (missing.length) {
    all = [...all, ...missing];
    scoped = [...scoped, ...missing];
    changed = true;
  }

  for (const worker of listWorkers()) {
    if (scoped.some((e) => e.workerId === worker.workerId)) continue;
    const responsibility =
      "连接远程执行服务，完成代码分析、研发任务和结果交付。";
    const created: Employee = {
      id: randomUUID(),
      nickname: scoped.some((e) => e.nickname === "知行")
        ? `知行 ${scoped.filter((e) => e.workerId).length + 1}`
        : "知行",
      role: "研发执行",
      responsibility,
      systemPrompt: defaultSystemPrompt("研发执行", responsibility),
      skills: ["代码分析", "任务执行", "研发协作"],
      avatar: "slate",
      workDirectory: "",
      workerId: worker.workerId,
      workspaceId,
    };
    all.unshift(created);
    scoped.unshift(created);
    changed = true;
  }

  if (changed) writeAll(all);
  return scoped;
}

export function saveEmployee(
  workspaceId: number,
  id: string | null,
  input: unknown,
): Employee {
  const data = employeeSchema.parse(input);
  const all = readAll();
  const scoped = all.filter((e) => e.workspaceId === workspaceId);
  if (id && !scoped.some((e) => e.id === id)) throw new Error("数字员工不存在");
  if (
    data.workerId &&
    all.some(
      (e) =>
        e.id !== id &&
        e.workerId === data.workerId &&
        e.workspaceId === workspaceId,
    )
  ) {
    throw new Error("该远程服务已绑定其他数字员工");
  }
  const employee: Employee = {
    ...data,
    id: id || randomUUID(),
    workspaceId,
    ecosystemSeeded: scoped.find(employee => employee.id === id)?.ecosystemSeeded,
  };
  const index = all.findIndex((e) => e.id === id && e.workspaceId === workspaceId);
  if (index < 0) all.push(employee);
  else all[index] = employee;
  writeAll(all);
  return employee;
}
