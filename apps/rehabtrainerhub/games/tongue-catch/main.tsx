import 'pixi.js/unsafe-eval';
import ReactDOM from 'react-dom/client';
import './game.css';
import './rules.css';
import './results.css';
import './theme.css';
import { LanguageProvider } from './i18n/useT';
import { InstallHubBridge } from './runtime/hubBridge';
import { InstallPanelTheme } from './runtime/theme';
import { TongueCatchGame } from './TongueCatchGame';

InstallPanelTheme();
InstallHubBridge();
const rootElement = document.getElementById('root');
if (rootElement) ReactDOM.createRoot(rootElement).render(<LanguageProvider><TongueCatchGame /></LanguageProvider>);
