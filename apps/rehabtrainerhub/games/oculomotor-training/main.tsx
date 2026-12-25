import React from 'react';
import ReactDOM from 'react-dom/client';
import { LanguageProvider } from './i18n/useT';
import { InstallHubBridge } from './runtime/hubBridge';
import { InstallPanelTheme } from './runtime/theme';
import { InstallEyeInput } from './runtime/experiment';
import { OculomotorTrainingGame } from './OculomotorTrainingGame';
import './game.css';
import './rules.css';
import './results.css';
import './theme.css';

InstallPanelTheme();
InstallHubBridge();
InstallEyeInput();
const root = document.getElementById('root');
if (root) ReactDOM.createRoot(root).render(<React.StrictMode><LanguageProvider><OculomotorTrainingGame /></LanguageProvider></React.StrictMode>);
