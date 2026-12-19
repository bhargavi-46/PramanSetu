import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import 'leaflet/dist/leaflet.css';
import './index.css';
import App from './App.tsx';
import { I18nProvider } from './i18n';
import { AppProvider } from './state';
import { GuideProvider } from './components/guide/GuideProvider';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <AppProvider>
          <GuideProvider>
            <App />
          </GuideProvider>
        </AppProvider>
      </I18nProvider>
    </MotionConfig>
  </StrictMode>,
);
