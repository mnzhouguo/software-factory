import { getAgentTcpConfig } from "./config.js";
import { bindAgentTcpServer } from "./orchestration.js";
import { startAgentTcpServer } from "./tcp/server.js";

export function startAgentDomain() {
  const cfg = getAgentTcpConfig();
  const tcp = startAgentTcpServer({
    host: cfg.host,
    port: cfg.port,
    workerToken: cfg.workerToken,
  });
  bindAgentTcpServer(tcp);
  return tcp;
}
