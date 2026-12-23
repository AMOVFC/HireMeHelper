import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

const ICONS = {
  16: 'public/icons/icon-16.png',
  32: 'public/icons/icon-32.png',
  48: 'public/icons/icon-48.png',
  128: 'public/icons/icon-128.png',
};

// Keep permissions minimal: every entry needs a justification in the
// Chrome Web Store listing (see docs/PERMISSIONS.md).
export default defineManifest({
  manifest_version: 3,
  name: 'HireMeHelper',
  description: pkg.description,
  version: pkg.version,
  icons: ICONS,
  action: { default_title: 'Open HireMeHelper', default_icon: ICONS },
  background: { service_worker: 'src/background/index.ts', type: 'module' },
  side_panel: { default_path: 'src/sidepanel/index.html' },
  options_page: 'src/options/index.html',
  permissions: ['storage', 'sidePanel', 'activeTab', 'scripting'],
  // Asked for only when the user turns on AI drafting with their own Ollama.
  optional_host_permissions: ['http://127.0.0.1:11434/*'],
  content_scripts: [
    {
      // Supported ATS hosts get the content script automatically.
      // Other sites are reached on demand via activeTab + scripting.
      matches: [
        'https://boards.greenhouse.io/*',
        'https://job-boards.greenhouse.io/*',
        'https://boards.eu.greenhouse.io/*',
        'https://job-boards.eu.greenhouse.io/*',
        'https://jobs.lever.co/*',
        'https://jobs.eu.lever.co/*',
        'https://jobs.ashbyhq.com/*',
        'https://*.myworkdayjobs.com/*',
        'https://*.myworkdaysite.com/*',
        'https://*.icims.com/*',
        'https://*.avature.net/*',
      ],
      js: ['src/content/index.ts'],
      run_at: 'document_idle',
      // Company career sites often embed the Greenhouse form in an iframe.
      all_frames: true,
    },
  ],
});
