import fs from "node:fs/promises";
import path from "node:path";
import { getCodexConfig } from "../../../server/src/config.js";
import type { ClarificationItem, SourceType } from "../../goal/server/types.js";
import { dispatchPromptAndWait } from "./orchestration.js";
import { listWorkers } from "./workers.js";

export type CodexRequirementResult = {
  markdown: string;
  title: string;
  clarifications: ClarificationItem[];
  rawOutput: string;
};

function buildPrompt(input: {
  sourceType: SourceType;
  title: string;
  content: string;
}): string {
  const sourceLabel =
    input.sourceType === "wechat_chat"
      ? "企业微信群聊记录"
      : input.sourceType === "meeting_transcript"
        ? "头脑风暴会议录音转写/纪要"
        : "手工输入材料";

  return [
    "你是产品工厂平台的「需求管理数字员工」。",
    "请根据下列原始材料，生成一份可用于研发的标准需求文档。",
    "",
    `材料类型：${sourceLabel}`,
    `建议标题：${input.title}`,
    "",
    "【原始材料开始】",
    input.content,
    "【原始材料结束】",
    "",
    "输出要求（非常重要）：",
    "1. 先输出一个 JSON 代码块，格式：",
    "```json",
    '{"title":"优化后的标题","clarifications":[{"question":"...","reason":"..."}]}',
    "```",
    "2. 然后输出完整中文 Markdown 需求文档（不要再包一层代码块）。",
    "3. Markdown 至少包含：背景、目标、范围、非目标、用户角色、功能需求、验收标准、风险与依赖、待澄清问题。",
    "4. 不要编造材料中不存在的硬性事实；不确定处写入 clarifications 与待澄清章节。",
    "5. 不要尝试读写本地文件，只在回复中输出结果。",
  ].join("\n");
}

function parseAgentOutput(
  raw: string,
  fallbackTitle: string,
): CodexRequirementResult {
  let title = fallbackTitle;
  let clarifications: ClarificationItem[] = [];
  let markdown = raw.trim();

  const fence = raw.match(/```json\s*([\s\S]*?)```/i);
  if (fence?.[1]) {
    try {
      const parsed = JSON.parse(fence[1]) as {
        title?: string;
        clarifications?: ClarificationItem[];
      };
      if (parsed.title) title = parsed.title;
      if (Array.isArray(parsed.clarifications)) {
        clarifications = parsed.clarifications.map((item) =>
          typeof item === "string"
            ? { question: item }
            : {
                question: item.question,
                reason: item.reason,
              },
        );
      }
      markdown = raw.replace(fence[0], "").trim();
    } catch {
      // keep raw markdown
    }
  }

  if (markdown.startsWith("```")) {
    markdown = markdown
      .replace(/^```(?:markdown|md)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }

  if (!markdown) {
    throw new Error("Codex 未产出需求 Markdown");
  }

  return {
    markdown,
    title: title.trim() || fallbackTitle,
    clarifications,
    rawOutput: raw,
  };
}

async function runViaAgentTcp(prompt: string, cwd: string): Promise<string> {
  const cfg = getCodexConfig();
  const online = listWorkers().filter((w) => w.online);
  if (!online.length) {
    throw new Error(
      "没有在线的 Agent Worker。请先启动 npm run dev:daemon:cpp",
    );
  }

  const run = await dispatchPromptAndWait({
    prompt,
    cwd,
    labels: ["codex"],
    meta: { source: "goal.requirement" },
    timeoutMs: cfg.timeoutMs,
  });

  if (run.status !== "succeeded" || !run.output?.trim()) {
    throw new Error(
      run.error ||
        `Agent Run ${run.runId} 未成功（status=${run.status}）`,
    );
  }
  return run.output.trim();
}

export async function generateRequirementWithCodex(input: {
  sourceType: SourceType;
  title: string;
  content: string;
  runId: number;
}): Promise<CodexRequirementResult> {
  const cfg = getCodexConfig();
  const workDir = path.join(cfg.workRoot, `req-${input.runId}`);
  await fs.mkdir(workDir, { recursive: true });
  await fs.writeFile(path.join(workDir, "source.txt"), input.content, "utf8");

  const prompt = buildPrompt({
    sourceType: input.sourceType,
    title: input.title,
    content: input.content,
  });
  await fs.writeFile(path.join(workDir, "prompt.txt"), prompt, "utf8");

  const rawOutput = await runViaAgentTcp(prompt, workDir);
  if (!rawOutput) {
    throw new Error("Codex 无输出");
  }
  return parseAgentOutput(rawOutput, input.title);
}
