import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// The data files in /public are copied into /dist next to the pages. Cloudflare serves /dist.
export default defineConfig({
  plugins: [react()],
  base: './',
  publicDir: '../public',
  resolve: { alias: { '@shared': at('../shared') } },
  server: { fs: { allow: ['..'] } },
  build: { outDir: '../dist', emptyOutDir: true, sourcemap: false },
});
