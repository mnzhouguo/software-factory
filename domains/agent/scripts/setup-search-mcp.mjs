import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const environment = path.join(root, ".data", "mcp-search-venv");
const executable = path.join(environment, process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const requirements = path.join(root, "domains", "agent", "server", "mcp-requirements.txt");
const cleanEnv = { ...process.env };
delete cleanEnv.PYTHONPATH;

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", env: cleanEnv });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed with exit code ${result.status}`);
}

if (!fs.existsSync(executable)) {
  const bootstrap = process.env.MCP_BOOTSTRAP_PYTHON || (process.platform === "win32" ? "py" : "python3");
  const args = process.platform === "win32" && !process.env.MCP_BOOTSTRAP_PYTHON ? ["-3"] : [];
  run(bootstrap, [...args, "-m", "venv", environment]);
}
run(executable, ["-m", "pip", "install", "-r", requirements]);
console.log(`Search MCP installed in ${environment}`);
