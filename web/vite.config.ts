import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "src"),
      "@domains/goal": path.resolve(rootDir, "../domains/goal/web"),
      "@domains/task": path.resolve(rootDir, "../domains/task/web"),
      "@domains/agent": path.resolve(rootDir, "../domains/agent/web"),
      "@domains/knowledge": path.resolve(rootDir, "../domains/knowledge/web"),
      "@domains/governance": path.resolve(rootDir, "../domains/governance/web"),
      "@domains/ops": path.resolve(rootDir, "../domains/ops/web"),
      "@domains/portal": path.resolve(rootDir, "../domains/portal/web"),
      "@domains/workspace": path.resolve(rootDir, "../domains/workspace/web"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3780",
        changeOrigin: true,
      },
    },
  },
});
