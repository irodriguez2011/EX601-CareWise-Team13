import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Port 5173 matches the CORS origin allowed by backend/carewise/presentation/api.py.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './fe_test/setup.js',
    include: ['fe_test/**/*.test.{js,jsx}'],
  },
});
