import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The API compares Origin with Host, so pass the original Host through.
    proxy: { '/api': { target: 'http://localhost:4321', changeOrigin: false } },
  },
  test: { environment: 'jsdom' },
});
