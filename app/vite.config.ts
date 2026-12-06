import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Frontend 9100, backend 9101
// Moved off 9000/9001 because they clash with a WSL Jupyter kernel on this PC. If ports clash again, override with APP_PORT / SVR_PORT
const appPort = Number(process.env.APP_PORT ?? 9100);
const svrPort = Number(process.env.SVR_PORT ?? 9101);

export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves the demo under /strategy_note/ (set by the deploy workflow)
  base: process.env.VITE_BASE ?? '/',
  server: {
    host: '0.0.0.0',
    port: appPort,
    strictPort: true,
    proxy: { '/api': `http://localhost:${svrPort}` },
  },
  preview: { host: '0.0.0.0', port: appPort },
});
