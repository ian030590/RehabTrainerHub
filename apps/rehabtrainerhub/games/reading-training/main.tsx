import ReactDOM from 'react-dom/client';
import './game.css';
import './rules.css';
import './results.css';
import './theme.css';
import { LanguageProvider } from './i18n/useT';
import { InstallHubBridge } from './runtime/hubBridge';
import { InstallPanelTheme } from './runtime/panelTheme';
import { ReadingTrainingGame } from './ReadingTrainingGame';

InstallPanelTheme();
InstallHubBridge();
const rootElement = document.getElementById('root');
if (rootElement) ReactDOM.createRoot(rootElement).render(<LanguageProvider><ReadingTrainingGame /></LanguageProvider>);
