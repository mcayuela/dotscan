import type { Plugin, PreviewServer, ViteDevServer } from "vite";
import { serveApi } from "./nodeAdapter.ts";
import type { ScanConfig } from "./scanBraille.ts";

/** Munta /api/* dins del servidor de Vite (dev i preview): un sol procés, un sol port. */
export function dotscanApi(config: () => ScanConfig): Plugin {
  const mount = (server: ViteDevServer | PreviewServer) => {
    server.middlewares.use((req, res, next) => {
      serveApi(req, res, config()).then(
        (handled) => {
          if (!handled) next();
        },
        next,
      );
    });
  };
  return { name: "dotscan-api", configureServer: mount, configurePreviewServer: mount };
}
