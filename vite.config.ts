import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { dotscanApi } from "./server/vitePlugin.ts";

export default defineConfig(({ mode }) => {
  // Les variables sense prefix VITE_ només es llegeixen al servidor: mai arriben al navegador.
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), dotscanApi(() => ({ obrServiceUrl: env.OBR_SERVICE_URL }))],
    server: { host: false, port: 5173 },
  };
});
