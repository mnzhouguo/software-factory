import type { DeviceData } from "./DeviceProject";
import { apiRequest } from "@/api/http";

export type Entry = { at: number; action: string; text: string };
export type Task = {
  id: string;
  title: string;
  status: string;
  assignee: string;
  criteria: string;
  agent?: string;
  due?: string;
  rev?: number;
  mode?: string;
  depends?: string[];
  versions?: Entry[];
  events?: Entry[];
};
export type Asset = {
  mime?: string;
  id: string;
  name: string;
  kind: string;
  parent?: string;
  version?: number;
  size: number;
  updatedAt: number;
};
export type Item = {
  id: string;
  title: string;
  goal: string;
  owner: string;
  managers?: string[];
  members: string[];
  tasks: Task[];
  assets?: Asset[];
  createdAt?: number;
  updatedAt?: number;
};
export type PlanCard = {
  id: string;
  rev: number;
  title: string;
  description: string;
  stage: "todo" | "doing" | "review" | "done";
  assignee?: string | null;
  due?: string | null;
  updated: number;
};
export type ProjectBinding = {
  experts: string[]
  skills: string[]
  connectors: string[]
  members: string[]
}
export type TeamProject = Item & {
  plans: PlanCard[];
  canManage: boolean;
  phase: string;
  rev: number;
  approved: boolean;
  tester: string;
  developer: string;
  binding?: ProjectBinding & { enabled: boolean };
  created: number;
  criteria: string[];
  capabilityVersion: number | null;
  canExecute?: boolean;
  events: {
    op: string;
    actor: string;
    rev: number;
    created: number;
    detail: {
      build?: string;
      reason?: string;
      report?: string;
      device?: string;
      system?: string;
      results?: string[];
      digest?: string;
      run?: string;
      enabled?: boolean;
    };
  }[];
  files: { id: string; filename: string; kind: string; digest: string; created: number }[];
};
type Person = {
  fullName?: string;
  position?: string;
  id: string;
  name: string;
  admin?: boolean;
  external?: boolean;
  disabled?: boolean;
};
export type Team = {
  account: { admin: boolean };
  me: string;
  people: Person[];
  agents: { id: string; role: string; skills: string[]; responsibility: string }[];
  catalog: {
    skills: Record<string, { name: string; description: string }>;
    connectors: Record<string, { name: string; description: string }>;
  };
  projects: TeamProject[];
};

export function team<T = unknown>(body: object) {
  return apiRequest<T>("/api/work/team", { method: "POST", body: JSON.stringify(body) });
}
export function device<T = unknown>(op: string, args: object = {}) {
  return apiRequest<T>("/api/work", {
    method: "POST",
    body: JSON.stringify({ ...args, op, scope: "workspace" }),
  });
}
export const sourceTitle = { team: "团队项目", device: "设备项目" };
export type Source = keyof typeof sourceTitle;
export function projectUrl(source: Source, id: string, task?: string) {
  return (
    "/work?source=" +
    source +
    "&project=" +
    encodeURIComponent(id) +
    (task ? "&task=" + encodeURIComponent(task) : "")
  );
}
export function time(ts?: number | string) {
  return ts
    ? new Date(ts).toLocaleString("zh-CN", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "—";
}
export const isLate = (t: Task) => !!t.due && t.status !== "done" && Date.parse(t.due) < Date.now();

export async function loadWork() {
  const [staff, devices] = await Promise.all([
    team<Team>({ op: "list", scope: "audit" }),
    device<DeviceData>("list"),
  ]);
  const names = new Map(staff.people.map((p) => {
    const label = p.fullName ? [p.fullName, p.name, p.position].filter(Boolean).join(" · ") : p.name;
    return [p.id, label + (p.disabled ? "（停用）" : "")] as const;
  }));
  const person = (id: string) => names.get(id) ?? (id === devices.me ? "我" : "设备 " + id.slice(0, 8));
  const project = (p: Item, source: Source, phase?: string, updated?: number) => {
    const key = source + ":" + p.id;
    const tasks = p.tasks.map((t) => ({
      ...t,
      delivery: source === "device" || t.id === p.id + "-2",
      key: key + ":" + t.id,
      source,
      project: p.title,
      owner: person(p.owner),
      late: isLate(t),
      assigneeName: person(t.assignee),
      url: projectUrl(source, p.id, t.id),
      status:
        source === "team" && t.status === "pending"
          ? "authorize"
          : t.depends?.some((id) => p.tasks.find((a) => a.id === id)?.status !== "done")
            ? "waiting"
            : t.status,
    }));
    const done = tasks.filter((t) => t.status === "done").length;
    const status =
      phase === "pending"
        ? "authorize"
        : (phase ??
          (!tasks.length
            ? "idle"
            : done === tasks.length
              ? "done"
              : (["review", "failed", "help", "running"].find((s) => tasks.some((t) => t.status === s)) ??
                "active")));
    return {
      key,
      id: p.id,
      members: source === "team" ? p.members : [...new Set([p.owner, ...p.members, ...(p.managers ?? [])])],
      title: p.title,
      source,
      owner: person(p.owner),
      goal: p.goal,
      done,
      tasks,
      status,
      updated: updated ?? p.updatedAt ?? p.createdAt ?? 0,
      url: projectUrl(source, p.id),
    };
  };
  const projects = [
    ...staff.projects.map((p) =>
      project(p, "team", p.phase, Math.max(p.plans?.[0]?.updated ?? 0, p.events[0]?.created ?? p.created)),
    ),
    ...devices.projects.map((p) => project(p, "device")),
  ].sort((a, b) => b.updated - a.updated);
  return { staff, devices, person, projects, tasks: projects.flatMap((p) => p.tasks) };
}
export type Work = Awaited<ReturnType<typeof loadWork>>;
