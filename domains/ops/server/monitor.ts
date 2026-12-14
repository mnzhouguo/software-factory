import { execCommand } from "./ssh.js";

export type DiskMount = {
  filesystem: string;
  size: string;
  used: string;
  avail: string;
  usePercent: number;
  mountedOn: string;
};

export type MonitorSnapshot = {
  collectedAt: string;
  hostname: string;
  uptime: string;
  loadAverage: number[];
  memory: {
    totalKb: number;
    usedKb: number;
    freeKb: number;
    availableKb: number;
  };
  disks: DiskMount[];
  topProcesses: Array<{
    pid: string;
    user: string;
    cpu: string;
    mem: string;
    command: string;
  }>;
  raw: {
    uptime: string;
    free: string;
    df: string;
  };
};

function parseLoad(uptimeLine: string): number[] {
  const m = uptimeLine.match(
    /load average:\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)/i,
  );
  if (!m) return [];
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function parseMem(freeOut: string) {
  const line = freeOut
    .split("\n")
    .find((l) => l.toLowerCase().startsWith("mem:"));
  if (!line) {
    return { totalKb: 0, usedKb: 0, freeKb: 0, availableKb: 0 };
  }
  const parts = line.trim().split(/\s+/);
  // Mem: total used free shared buff/cache available
  return {
    totalKb: Number(parts[1] || 0),
    usedKb: Number(parts[2] || 0),
    freeKb: Number(parts[3] || 0),
    availableKb: Number(parts[6] || parts[3] || 0),
  };
}

function parseDf(dfOut: string): DiskMount[] {
  const lines = dfOut.trim().split("\n").slice(1);
  return lines
    .map((line) => line.trim().split(/\s+/))
    .filter((p) => p.length >= 6)
    .map((p) => ({
      filesystem: p[0],
      size: p[1],
      used: p[2],
      avail: p[3],
      usePercent: Number(String(p[4]).replace("%", "")) || 0,
      mountedOn: p.slice(5).join(" "),
    }))
    .filter(
      (d) =>
        d.mountedOn === "/" ||
        d.mountedOn.startsWith("/home") ||
        d.filesystem.startsWith("/dev/"),
    );
}

function parseTop(psOut: string) {
  return psOut
    .trim()
    .split("\n")
    .slice(1)
    .filter(Boolean)
    .map((line) => {
      const parts = line.trim().split(/\s+/);
      return {
        pid: parts[0] || "",
        user: parts[1] || "",
        cpu: parts[2] || "",
        mem: parts[3] || "",
        command: parts.slice(4).join(" "),
      };
    });
}

export async function collectMonitor(): Promise<MonitorSnapshot> {
  const script = [
    "echo '__HOST__'",
    "hostname",
    "echo '__UPTIME__'",
    "uptime",
    "echo '__FREE__'",
    "free -k",
    "echo '__DF__'",
    "df -h",
    "echo '__PS__'",
    "ps -eo pid,user,pcpu,pmem,comm --sort=-pcpu | head -n 12",
  ].join("; ");

  const result = await execCommand(script, 45_000);
  if (result.code !== 0) {
    throw new Error(result.stderr || result.stdout || "monitor failed");
  }

  const text = result.stdout;
  const section = (name: string, next?: string) => {
    const start = text.indexOf(`__${name}__`);
    if (start < 0) return "";
    const from = start + `__${name}__`.length;
    const end = next ? text.indexOf(`__${next}__`, from) : text.length;
    return text.slice(from, end < 0 ? undefined : end).trim();
  };

  const hostname = section("HOST", "UPTIME");
  const uptime = section("UPTIME", "FREE");
  const free = section("FREE", "DF");
  const df = section("DF", "PS");
  const ps = section("PS");

  return {
    collectedAt: new Date().toISOString(),
    hostname,
    uptime,
    loadAverage: parseLoad(uptime),
    memory: parseMem(free),
    disks: parseDf(df),
    topProcesses: parseTop(ps),
    raw: { uptime, free, df },
  };
}
