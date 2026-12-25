import './game.css';
import './rules.css';
import './results.css';
import './theme.css';
import { ExitGame, InstallHubBridge } from './runtime/hubBridge';
import { InstallPanelTheme } from './runtime/theme';
import { LanguageProvider } from './i18n/useT';
import ReactDOM from 'react-dom/client';
import { MotorCortexRehabGame } from './MotorCortexRehabGame';

InstallPanelTheme();
InstallHubBridge();
const root = document.getElementById('root');
if (root) ReactDOM.createRoot(root).render(<LanguageProvider><MotorCortexRehabGame onExit={ExitGame} /></LanguageProvider>);
