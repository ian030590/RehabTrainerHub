import ReactDOM from 'react-dom/client';
import { VisualPerceptionGame } from './VisualPerceptionGame';
import { LanguageProvider } from './i18n/useT';
import { InstallHubBridge } from './runtime/hubBridge';
import { InstallPanelTheme } from './runtime/theme';
import './game.css';
import './rules.css';
import './results.css';
import './theme.css';

InstallPanelTheme();
InstallHubBridge();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <LanguageProvider><VisualPerceptionGame /></LanguageProvider>,
);
