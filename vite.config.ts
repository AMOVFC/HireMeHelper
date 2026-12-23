import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import { fileURLToPath } from 'node:url';
import manifest from './manifest.config.ts';

/**
 * CRXJS lets every website load the on-demand script, which would let any site detect the
 * extension. chrome.scripting doesn't need that, so the entry is taken out of the manifest.
 */
function hideInjectedScript(): Plugin {
  return {
    name: 'hide-injected-script',
    apply: 'build',
    enforce: 'post',
    writeBundle(options) {
      const file = `${options.dir}/manifest.json`;
      const built = JSON.parse(readFileSync(file, 'utf-8'));
      built.web_accessible_resources = built.web_accessible_resources.filter(
        (r: { matches: string[] }) => !r.matches.includes('https://*/*'),
      );
      writeFileSync(file, JSON.stringify(built, null, 2));
    },
  };
}

export default defineConfig({
  plugins: [react(), crx({ manifest }), hideInjectedScript()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { outDir: 'dist', emptyOutDir: true },
  server: { port: 5173, strictPort: true, hmr: { port: 5173 } },
});
