import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import i18nBabel from './scripts/i18n-babel.mjs';

// Text in the app's own screens is translated at build time (see scripts/i18n-babel.mjs).
const app = react({ babel: (id) => ({ plugins: /\/src\/(app\/|site\/Account|PayQr)/.test(id) ? [[i18nBabel, {}]] : [] }) });

export default defineConfig({ plugins: [app], build: { target: 'es2022', assetsInlineLimit: 0 } });
