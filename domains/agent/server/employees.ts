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

export function defaultSystemPrompt(role: string, responsibility: string): string {
  return `你是「${role}」专家。\n职责：${responsibility}`;
}

const file =
  process.env.AGENT_EMPLOYEE_FILE ||
  path.join(ROOT, ".data", "digital-employees.json");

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
    skills: ["项目构建", "资源监控", "故障排查"],
    avatar: "blue",
    workDirectory: "workspaces/build",
    workerId: null,
  },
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
  // 手动维护的空间允许空名单，不从模板或在线节点自动创建 Agent。
  if (fs.existsSync(`${file}.${workspaceId}.manual`)) return scoped;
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
