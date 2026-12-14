import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const wd = "d:/code/oh_server_ma/.data/agent-workspaces/manual-test3";
fs.mkdirSync(wd, { recursive: true });

const content =
  "张三: 客户希望平板支持扫码模组\n李四: 需要驱动和设置页\n王五: 验收要能扫码成功并记日志\n";
const prompt = [
  "你是需求管理数字员工。",
  "根据材料生成中文需求 Markdown。",
  "先输出 json 代码块 {\"title\":\"...\",\"clarifications\":[]}，再输出 Markdown 正文。",
  "不要读写文件。",
  "",
  "【原始材料开始】",
  content,
  "【原始材料结束】",
].join("\n");

const bin = "C:/Users/admin/.codex/.sandbox-bin/codex.exe";
const child = spawn(
  bin,
  ["exec", "--sandbox", "read-only", "--skip-git-repo-check", "-C", wd, "-"],
  { cwd: wd, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] },
);

let out = "";
child.stdout.on("data", (d) => {
  out += d.toString();
});
child.stderr.on("data", (d) => process.stderr.write(d));
child.on("close", (code) => {
  console.log("code", code);
  console.log("OUT_LEN", out.length);
  console.log(out.slice(0, 1200));
  process.exit(code ?? 0);
});
child.stdin.write(prompt, "utf8");
child.stdin.end();
