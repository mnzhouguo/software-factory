export type OpPreset = {
  id: string;
  title: string;
  description: string;
  command: string;
  timeoutMs?: number;
};

export const OP_PRESETS: OpPreset[] = [
  {
    id: "whoami",
    title: "身份信息",
    description: "whoami / id / hostname",
    command: "whoami; id; hostname; uname -a",
  },
  {
    id: "uptime",
    title: "运行时间",
    description: "uptime 与负载",
    command: "uptime",
  },
  {
    id: "df",
    title: "磁盘空间",
    description: "df -h",
    command: "df -h",
  },
  {
    id: "free",
    title: "内存",
    description: "free -h",
    command: "free -h",
  },
  {
    id: "top-cpu",
    title: "CPU 占用进程",
    description: "按 CPU 排序前 20",
    command: "ps -eo pid,user,pcpu,pmem,comm --sort=-pcpu | head -n 21",
  },
  {
    id: "build-tools",
    title: "编译工具检查",
    description: "python3/git/repo/ninja/gcc/ccache",
    command:
      "command -v python3; command -v git; command -v repo; command -v ninja; command -v clang; command -v gcc; command -v ccache; true",
  },
  {
    id: "home-ls",
    title: "家目录",
    description: "列出 ~ 前 40 项",
    command: "ls -la ~ | head -n 40",
  },
  {
    id: "ccache-stats",
    title: "ccache 状态",
    description: "ccache -s（若可用）",
    command: "ccache -s 2>/dev/null || echo 'ccache unavailable'",
  },
];

export function getPreset(id: string): OpPreset | undefined {
  return OP_PRESETS.find((p) => p.id === id);
}
