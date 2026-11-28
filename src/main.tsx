import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { PWAUpdatePrompt } from './components/pwa/PWAUpdatePrompt.tsx';
import './index.css';
import './features/settings/settingsRepository.ts';

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <PWAUpdatePrompt />
  </>
);
