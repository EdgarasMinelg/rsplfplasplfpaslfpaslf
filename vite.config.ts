import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  server: {
    hmr: false,
    middlewareMode: false,
  },
  define: {
    __WS_TOKEN__: JSON.stringify(''), // Prevent undefined WS token error
  },
});
