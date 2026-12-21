import ReactDOM from 'react-dom/client';
import { VisualPerceptionGame } from './VisualPerceptionGame';
import { LanguageProvider } from './i18n/useT';
import { InstallHubBridge } from './runtime/hubBridge';
import './game.css';
import './rules.css';
import './results.css';

InstallHubBridge();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <LanguageProvider><VisualPerceptionGame /></LanguageProvider>,
);
