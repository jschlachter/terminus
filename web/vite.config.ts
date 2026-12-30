import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The API compares Origin with Host, so pass the original Host through.
    proxy: { '/api': { target: 'http://localhost:4321', changeOrigin: false } },
  },
  test: {
    environment: 'jsdom',
    coverage: {
      // Count files that no test imports, too.
      include: ['src/**/*.{ts,tsx}'],
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
