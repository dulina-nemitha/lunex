import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv, type Plugin} from 'vite';
import {seo} from './seo.ts';

const rootDir = import.meta.dirname;
const partialsDir = path.resolve(rootDir, 'partials');

/**
 * Every top-level *.html file is a page of the marketing site. index.html also
 * serves the customer cards (/username) and the portal.
 */
const pages = Object.fromEntries(
  fs
    .readdirSync(rootDir)
    .filter((f) => f.endsWith('.html'))
    .map((f) => [f.replace(/\.html$/, ''), path.resolve(rootDir, f)]),
);

/**
 * Replaces `<!-- @include name -->` with partials/name.html so the header,
 * footer and order dialog live in one place and are shared by all pages.
 */
const include = (html: string, depth = 0): string =>
  html.replace(/<!--\s*@include\s+([\w-]+)\s*-->/g, (_m, name: string) => {
    const file = path.resolve(partialsDir, `${name}.html`);
    if (depth > 4 || !fs.existsSync(file)) {
      throw new Error(`Missing partial: partials/${name}.html`);
    }
    return include(fs.readFileSync(file, 'utf8'), depth + 1);
  });

function htmlPartials(): Plugin {
  return {
    name: 'html-partials',
    transformIndexHtml: {order: 'pre', handler: (html) => include(html)},
    configureServer(server) {
      server.watcher.add(partialsDir);
      server.watcher.on('change', (file) => {
        if (file.startsWith(partialsDir)) server.ws.send({type: 'full-reload'});
      });
    },
  };
}

// Written into every page by partials/head.html; the site cannot work without them.
const requiredEnv = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'];

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, rootDir, 'VITE_');
  const missing = requiredEnv.filter((key) => !env[key]);
  if (missing.length) {
    throw new Error(`Missing ${missing.join(', ')}. Copy .env.example to .env and fill it in.`);
  }
  return {
    build: {
      rollupOptions: {input: pages},
      // three.js is ~150 kB gzipped; it is lazy-loaded by the 3D viewer only.
      chunkSizeWarningLimit: 700,
    },
    plugins: [
      htmlPartials(),
      seo(rootDir, include),
      react(),
      tailwindcss(),
      // Copies static assets, fonts, and main.js into the build output so
      // plain static references resolve in production builds.
      (() => {
        let outDir = path.resolve(rootDir, 'dist');
        return {
          name: 'copy-static-assets',
          apply: 'build',
          configResolved(config) {
            outDir = path.resolve(config.root, config.build.outDir);
          },
          closeBundle(error?: Error): void {
            if (error || !fs.existsSync(outDir)) {
              return;
            }
            for (const dirName of ['assets', 'fonts']) {
              const srcDir = path.resolve(rootDir, dirName);
              if (fs.existsSync(srcDir)) {
                fs.cpSync(srcDir, path.resolve(outDir, dirName), {recursive: true, force: true});
              }
            }
            const mainJsSrc = path.resolve(rootDir, 'main.js');
            if (fs.existsSync(mainJsSrc)) {
              fs.copyFileSync(mainJsSrc, path.resolve(outDir, 'main.js'));
            }
          },
        } satisfies Plugin;
      })(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
    },
  };
});
