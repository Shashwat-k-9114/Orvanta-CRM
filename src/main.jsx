import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Site from './site/Site';
import './site/site.css';

const App = lazy(() => import('./app/App'));

createRoot(document.getElementById('root')).render(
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
