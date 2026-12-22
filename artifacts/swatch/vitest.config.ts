import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(root, 'src'),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*report*.test.tsx', 'src/**/*directory*.test.tsx', 'src/lib/follow-social.test.ts', 'src/lib/auth-startup.test.tsx'],
    restoreMocks: true,
    clearMocks: true,
  },
});
