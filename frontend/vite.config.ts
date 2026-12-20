/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

// Versão do app = campo "version" do package.json (fonte única; o front a mostra no rodapé da sidebar).
const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8')) as {
  version: string;
};

// https://vite.dev/config/
export default defineConfig({
  // `define` vale para o build, o dev server e o vitest (mesma config).
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // Origem exata liberada no CORS do backend (policy "Frontend").
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Teto folgado para máquinas lentas (Mac Intel, CI com 2 CPUs); o teste que passa não fica mais lento.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
