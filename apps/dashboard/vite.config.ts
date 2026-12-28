import { desktopBuild } from "../desktop/build-version.ts";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  define: { DESKTOP_BUILD: JSON.stringify(mode === "desktop" ? desktopBuild() : null) },
  plugins: [react(), mode === "desktop" && {
    name: "desktop-content-security-policy",
    transformIndexHtml() {
      return [{
        tag: "meta",
        attrs: {
          "http-equiv": "Content-Security-Policy",
          content: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'",
        },
        injectTo: "head-prepend" as const,
      }];
    },
  }],
  server: {
    host: "127.0.0.1",
    proxy: { "/api": { target: "http://127.0.0.1:4317", changeOrigin: false } },
  },
}));
