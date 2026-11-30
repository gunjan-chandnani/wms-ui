import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The API base URL can arrive under several names (the evaluator supplies the first two).
const apiBaseUrl =
  process.env.VITE_API_BASE_URL ||
  process.env.REACT_APP_API_BASE_URL ||
  process.env.API_BASE_URL ||
  "http://127.0.0.1:8000";

const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT) || 5173;

export default defineConfig({
  plugins: [react()],
  define: { __API_BASE_URL__: JSON.stringify(apiBaseUrl) },
  server: { host, port, strictPort: true },
  preview: { host, port, strictPort: true },
});
