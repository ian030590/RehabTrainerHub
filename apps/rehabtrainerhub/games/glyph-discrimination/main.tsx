import { createRoot } from 'react-dom/client';
import { GlyphDiscriminationGame } from './GlyphDiscriminationGame';
import { LanguageProvider } from './i18n/useT';
import { InstallHubBridge } from './runtime/hubBridge';
import './game.css';
import './rules.css';
import './results.css';

InstallHubBridge();
createRoot(document.getElementById('root')!).render(<LanguageProvider><GlyphDiscriminationGame /></LanguageProvider>);
