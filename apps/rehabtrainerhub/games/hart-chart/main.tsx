import ReactDOM from 'react-dom/client';
import { HartChartPage } from './HartChartPage';
import { LanguageProvider } from './i18n/useT';
import { InstallHubBridge } from './runtime/hubBridge';
import { InstallPanelTheme } from './runtime/theme';
import './game.css';
import './styles/hart-chart.css';
import './rules.css';
import './results.css';
import './theme.css';

InstallPanelTheme();
InstallHubBridge();
ReactDOM.createRoot(document.getElementById('root')!).render(<LanguageProvider><HartChartPage /></LanguageProvider>);
