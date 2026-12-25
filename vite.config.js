import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { createBackendProxy } from './server/proxy.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), basicSsl()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      https: {},
      proxy: {
        '/api/superuser': createBackendProxy(env.API_PROXY_TARGET || 'https://rider-booking-app.onrender.com'),
      },
    },
  };
});
