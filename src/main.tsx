import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initI18n } from './i18n';
import { App } from './ui/App';
import { initNavigation } from './ui/input/navigation';
import { loadPrefs } from './ui/prefs';
import { startUpdates } from './ui/update';
import './ui/global.css';

async function bootstrap(): Promise<void> {
  await initI18n(loadPrefs().language);
  initNavigation();
  startUpdates();
  const container = document.getElementById('root');
  if (!container) throw new Error('Missing #root');
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void bootstrap();
