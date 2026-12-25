import ReactDOM from 'react-dom/client';
import { ErrandsAlongTheWayGame } from './ErrandsAlongTheWayGame';
import { LanguageProvider } from './i18n/useT';
import { InstallHubBridge } from './runtime/hubBridge';
import { InstallPanelTheme } from './runtime/theme';
import './game.css';
import './rules.css';
import './results.css';

InstallPanelTheme();
InstallHubBridge();
ReactDOM.createRoot(document.getElementById('root')!).render(<LanguageProvider><ErrandsAlongTheWayGame /></LanguageProvider>);
