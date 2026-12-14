export function getAgentTcpConfig() {
  return {
    host: (process.env.AGENT_TCP_HOST || "0.0.0.0").trim(),
    port: Number(process.env.AGENT_TCP_PORT || 3790),
    workerToken: (process.env.AGENT_WORKER_TOKEN || "dev-worker-token").trim(),
  };
}
