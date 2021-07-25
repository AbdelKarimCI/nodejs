import reactRefresh from "@vitejs/plugin-react-refresh";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [reactRefresh()],
  server: {
    port: 3000,
    open: true
  },
  define: {
    __APP_VERSION__: JSON.stringify("1.0.0")
  }
});
