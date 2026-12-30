import { initBotId } from 'botid/client/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

const isDaemonRuntime =
  typeof document !== 'undefined' &&
  document.querySelector('meta[name="cs-runtime"]')?.getAttribute('content') === 'daemon';

if (import.meta.env.PROD && !isDaemonRuntime) {
  initBotId({
    protect: [
      { path: '/api/auth/login', method: 'POST', advancedOptions: { checkLevel: 'basic' } },
      { path: '/api/public/market', method: 'GET', advancedOptions: { checkLevel: 'basic' } },
      { path: '/api/public/sources', method: 'GET', advancedOptions: { checkLevel: 'basic' } },
      { path: '/api/public/history/*', method: 'GET', advancedOptions: { checkLevel: 'basic' } },
    ],
  });
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
