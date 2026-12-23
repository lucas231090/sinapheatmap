import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const defaultApiBaseUrl = "http://localhost:3333";
const apiBaseUrl = process.env.VITE_API_BASE_URL || defaultApiBaseUrl;

if (!process.env.VITE_API_BASE_URL) {
  console.warn(
    `VITE_API_BASE_URL não definida. Usando fallback local ${defaultApiBaseUrl} para o build.`,
  );
}

function normalizeTarget(rawTarget) {
  const target = String(rawTarget).trim();

  if (/^https?:\/\//i.test(target)) {
    return target;
  }

  if (/^\d+$/.test(target)) {
    return `http://localhost:${target}`;
  }

  return `http://${target}`;
}

const apiTarget = normalizeTarget(apiBaseUrl);

// Robôs de prévia (WhatsApp, Facebook, X, Slack) exigem URL absoluta em
// og:image / twitter:image. Com VITE_PUBLIC_URL definida no build, os caminhos
// relativos dessas meta tags viram absolutos; sem ela, ficam como estão.
const publicUrl = String(process.env.VITE_PUBLIC_URL || "")
  .trim()
  .replace(/\/+$/, "");

function absoluteSocialImagesPlugin() {
  return {
    name: "absolute-social-images",
    transformIndexHtml(html) {
      if (!publicUrl) return html;
      return html.replace(
        /(<meta\s+(?:property|name)="(?:og:image|twitter:image)"\s+content=")(\/[^"]*)"/g,
        (_, prefix, relativePath) => `${prefix}${publicUrl}${relativePath}"`,
      );
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [tailwindcss(), react(), absoluteSocialImagesPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
      "/uploads": {
        target: apiTarget,
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
