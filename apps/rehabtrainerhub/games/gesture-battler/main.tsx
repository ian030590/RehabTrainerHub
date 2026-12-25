import 'pixi.js/unsafe-eval';
import './game.css';
import './rules.css';
import './results.css';
import './theme.css';
import { ExitGame, InstallHubBridge } from './runtime/hubBridge';
import { InstallPanelTheme } from './runtime/theme';
import { LanguageProvider } from './i18n/useT';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { GestureBattlerGame } from './GestureBattlerGame';

InstallPanelTheme();
InstallHubBridge();

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <LanguageProvider><GestureBattlerGame onExit={ExitGame} /></LanguageProvider>,
  );
}
