import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command, mode }) => {
  const environment = loadEnv(mode, process.cwd(), "");

  if (command === "build" && mode === "production") {
    const apiBaseUrl = environment.VITE_API_BASE_URL?.trim();
    if (!apiBaseUrl) {
      throw new Error("VITE_API_BASE_URL is required for production builds");
    }

    let apiUrl: URL;
    try {
      apiUrl = new URL(apiBaseUrl);
    } catch {
      throw new Error("VITE_API_BASE_URL must be an HTTPS backend /api URL");
    }

    if (
      apiUrl.protocol !== "https:" ||
      apiUrl.username ||
      apiUrl.password ||
      apiUrl.search ||
      apiUrl.hash ||
      apiUrl.pathname.replace(/\/+$/, "") !== "/api" ||
      ["localhost", "127.0.0.1", "::1"].includes(apiUrl.hostname)
    ) {
      throw new Error("VITE_API_BASE_URL must be an HTTPS backend /api URL");
    }
  }

  const backendTarget =
    environment.API_PROXY_TARGET || "http://localhost:5000";

  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        "/api": {
          target: backendTarget,
          changeOrigin: true
        }
      }
    },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      clearMocks: true
    }
  };
});
