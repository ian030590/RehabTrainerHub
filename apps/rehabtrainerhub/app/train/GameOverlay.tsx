'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { HubGame } from '../gameCatalog';
import { WithLineNotice } from '../LineBrowserGate';
import { TrainingOverlay } from './TrainingOverlay';
import { PackageGameOverlay } from './PackageGameOverlay';
import { R2GameOverlay, type PracticeOverlayModes } from './R2GameOverlay';

type GameOverlayProps = { game: HubGame; onClose: () => void } & PracticeOverlayModes;

export function GameOverlay(props: GameOverlayProps) {
  return WithLineNotice(<OpenGame key={props.game.id} {...props} />, props.game, props.onClose);
}

function OpenGame({ game, onClose, planLaunch, captureSettings, onSaved }: GameOverlayProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  useLayoutEffect(() => { setDialog(hostRef.current?.querySelector('dialog') ?? null); }, [game.id]);
  return <div className="hub-game-overlay-host" ref={hostRef}>
    {game.launch.contract === 'catalog-v1'
    ? <TrainingOverlay module={game.launch.module} onClose={onClose} planLaunch={planLaunch} captureSettings={captureSettings} onSaved={onSaved} />
    : game.launch.contract === 'official-r2'
    ? <R2GameOverlay module={game.launch.module} onClose={onClose} planLaunch={planLaunch} captureSettings={captureSettings} onSaved={onSaved} />
    : <PackageGameOverlay game={game.launch.game} onClose={onClose} />}
    {dialog && createPortal(<div aria-hidden="true" className="hub-game-transition-surface" />, dialog)}
  </div>;
}
