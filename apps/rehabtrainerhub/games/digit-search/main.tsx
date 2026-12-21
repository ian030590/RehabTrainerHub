import ReactDOM from 'react-dom/client';
import { DigitSearchGame } from './DigitSearchGame';
import { LanguageProvider } from './i18n/useT';
import { InstallHubBridge } from './runtime/hubBridge';
import './game.css';
import './rules.css';
import './results.css';

InstallHubBridge();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <LanguageProvider><DigitSearchGame /></LanguageProvider>,
);
