import './zod-setup';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { loadConfig } from './config/config';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');
const root = createRoot(container);

loadConfig()
  .then((config) =>
    root.render(
      <StrictMode>
        <BrowserRouter>
          <App config={config} />
        </BrowserRouter>
      </StrictMode>,
    ),
  )
  .catch((err: unknown) => {
    console.error(err);
    root.render(
      <main id="main">
        <h1>TeqoCloud Account Portal</h1>
        <p role="alert">
          The portal could not start because its configuration is missing. Please try again later.
        </p>
      </main>,
    );
  });
