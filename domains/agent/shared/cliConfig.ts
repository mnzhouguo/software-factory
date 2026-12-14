/** Codex CLI options controlled by the platform and applied on remote Workers. */

export const SANDBOX_MODES = [
  "read-only",
  "workspace-write",
  "danger-full-access",
  "approve-for-me",
  "bypass",
] as const;

export type SandboxMode = (typeof SANDBOX_MODES)[number];

export const WEB_SEARCH_MODES = [
  "cached",
  "live",
  "indexed",
  "disabled",
] as const;

export type WebSearchMode = (typeof WEB_SEARCH_MODES)[number];

export type WorkerCliConfig = {
  /** Official sandbox / approval preset for `codex exec`. */
  sandboxMode: SandboxMode;
  /** Optional `-m` override. Empty = Worker local / env default. */
  model?: string;
  /** Force HTTPS-only Responses transport (skip WSS reconnect storms). */
  forceHttps?: boolean;
  /** Official `web_search` / `--search` behavior. */
  webSearch?: WebSearchMode;
  skipGitRepoCheck?: boolean;
  ephemeral?: boolean;
  ignoreUserConfig?: boolean;
  /** Explicit proxy for Codex child; empty = Worker auto-detect. */
  httpsProxy?: string;
  /** Used only with `-s` modes (not bypass / approve-for-me). */
  approvalPolicy?: "on-request" | "never";
};

export const DEFAULT_WORKER_CLI_CONFIG: WorkerCliConfig = {
  sandboxMode: "bypass",
  forceHttps: true,
  webSearch: "live",
  skipGitRepoCheck: true,
  ephemeral: true,
  ignoreUserConfig: false,
  approvalPolicy: "never",
};

export function normalizeCliConfig(
  input: Partial<WorkerCliConfig> | null | undefined,
  fallback: WorkerCliConfig = DEFAULT_WORKER_CLI_CONFIG,
): WorkerCliConfig {
  const src = input || {};
  const sandboxMode = SANDBOX_MODES.includes(src.sandboxMode as SandboxMode)
    ? (src.sandboxMode as SandboxMode)
    : fallback.sandboxMode;
  const webSearch = WEB_SEARCH_MODES.includes(src.webSearch as WebSearchMode)
    ? (src.webSearch as WebSearchMode)
    : fallback.webSearch;
  const approvalPolicy =
    src.approvalPolicy === "on-request" || src.approvalPolicy === "never"
      ? src.approvalPolicy
      : fallback.approvalPolicy;

  return {
    sandboxMode,
    model: typeof src.model === "string" ? src.model.trim() : fallback.model,
    forceHttps:
      typeof src.forceHttps === "boolean" ? src.forceHttps : fallback.forceHttps,
    webSearch,
    skipGitRepoCheck:
      typeof src.skipGitRepoCheck === "boolean"
        ? src.skipGitRepoCheck
        : fallback.skipGitRepoCheck,
    ephemeral:
      typeof src.ephemeral === "boolean" ? src.ephemeral : fallback.ephemeral,
    ignoreUserConfig:
      typeof src.ignoreUserConfig === "boolean"
        ? src.ignoreUserConfig
        : fallback.ignoreUserConfig,
    httpsProxy:
      typeof src.httpsProxy === "string"
        ? src.httpsProxy.trim()
        : fallback.httpsProxy,
    approvalPolicy,
  };
}

/** Human-readable hint for UI. */
export function sandboxModeHint(mode: SandboxMode): string {
  switch (mode) {
    case "read-only":
      return "只读分析：默认不改代码、命令受限（官方 exec 默认档）";
    case "workspace-write":
      return "可改工作区文件；出界/部分网络仍可能需审批";
    case "danger-full-access":
      return "宽权限（官方建议仅隔离环境）";
    case "approve-for-me":
      return "自动审批 + workspace-write（不可与 --sandbox 同开）";
    case "bypass":
      return "关闭沙箱与审批（--yolo）；可信本机 Worker 常用";
    default:
      return "";
  }
}
