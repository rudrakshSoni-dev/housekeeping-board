import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // In development the API runs separately; in production FastAPI serves both.
  server: { proxy: { "/api": "http://localhost:8000" } },
});
