import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

// Keep permissions minimal: every entry needs a justification in the
// Chrome Web Store listing (see docs/PERMISSIONS.md).
export default defineManifest({
  manifest_version: 3,
  name: 'HireMeHelper',
  description: pkg.description,
  version: pkg.version,
  action: { default_title: 'Open HireMeHelper' },
  background: { service_worker: 'src/background/index.ts', type: 'module' },
  side_panel: { default_path: 'src/sidepanel/index.html' },
  options_page: 'src/options/index.html',
  permissions: ['storage', 'sidePanel', 'activeTab', 'scripting'],
  content_scripts: [
    {
      // Supported ATS hosts get the content script automatically.
      // Other sites are reached on demand via activeTab + scripting.
      matches: [
        'https://boards.greenhouse.io/*',
        'https://job-boards.greenhouse.io/*',
        'https://jobs.lever.co/*',
        'https://jobs.ashbyhq.com/*',
        'https://*.myworkdayjobs.com/*',
      ],
      js: ['src/content/index.ts'],
      run_at: 'document_idle',
    },
  ],
});
