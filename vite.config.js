import { cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// The game loads most assets by path at runtime (e.g. './assets/audio/…' in JS strings),
// which Vite cannot see. Copy those static files into the build unchanged.
const STATIC = [
  'assets',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png',
  'sw.js',
];

export default defineConfig({
  // Relative URLs so the build works from any sub-path (e.g. GitHub Pages /Coreball_Proto/).
  base: './',
  // No public/ folder: assets stay at the repo root so the site also runs unbuilt.
  publicDir: false,
  server: { host: true },
  build: { outDir: 'dist', emptyOutDir: true },
  plugins: [
    {
      name: 'coreball-copy-static',
      apply: 'build',
      closeBundle() {
        for (const item of STATIC) {
          const from = resolve(import.meta.dirname, item);
          if (existsSync(from))
            cpSync(from, resolve(import.meta.dirname, 'dist', item), { recursive: true });
        }
      },
    },
  ],
});
