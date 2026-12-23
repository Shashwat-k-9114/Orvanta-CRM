import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource-variable/anek-devanagari/wght.css';
import '@fontsource-variable/noto-sans-arabic/wght.css';
import { loadLang } from './i18n/index.js';
import Site from './site/Site';
import './site/site.css';
import './site/home.css';

const App = lazy(() => import('./app/App'));

const start = () => createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={<p className="loading">Loading…</p>}>
        <Routes>
          <Route path="/app/*" element={<App />} />
          <Route path="/*" element={<Site />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
// The dictionary arrives before the first paint, so nobody sees a flash of English. If it fails, English is fine.
loadLang().catch(() => {}).finally(start);
