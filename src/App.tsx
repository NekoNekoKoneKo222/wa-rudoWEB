/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from 'react';
import { GameEngine, type TouchInputState } from './game/client/GameEngine';
import { useGameStore } from './store/gameStore';
import { CombatHud } from './components/CombatHud';
import { TouchControls } from './components/TouchControls';
import { Menus } from './components/Menus';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const touchRef = useRef<TouchInputState | null>(null);
  const screen = useGameStore((s) => s.screen);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new GameEngine(container);
    engineRef.current = engine;
    touchRef.current = engine.touch;

    // Prevent pinch zoom, Safari gesture zoom, & double-tap zoom inside iPad browser viewport
    const preventPinch = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    const preventGesture = (e: Event) => {
      e.preventDefault();
    };
    let lastTap = 0;
    const preventDoubleTap = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input, a, select, textarea')) return;
      const now = Date.now();
      if (now - lastTap < 280) {
        e.preventDefault();
      }
      lastTap = now;
    };
    document.addEventListener('touchmove', preventPinch, { passive: false });
    document.addEventListener('touchend', preventDoubleTap, { passive: false });
    document.addEventListener('gesturestart', preventGesture);
    document.addEventListener('gesturechange', preventGesture);

    return () => {
      document.removeEventListener('touchmove', preventPinch);
      document.removeEventListener('touchend', preventDoubleTap);
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      engine.dispose();
      engineRef.current = null;
      touchRef.current = null;
    };
  }, []);

  return (
    <main className="game-touch-surface relative w-screen h-screen overflow-hidden bg-[#070b14]">
      {/* Dedicated isolated WebGL canvas container (never torn down by React HUD updates) */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Menus / Title / Lobby / Weapons / Settings / Results */}
      <Menus
        onStartLocal={(cfg) => engineRef.current?.startLocalMatch(cfg)}
        onCreateRoom={(cfg) => engineRef.current?.createOnlineRoom(cfg)}
        onJoinRoom={(code, cfg) => engineRef.current?.joinOnlineRoom(code, cfg)}
        onUpdateRoom={(cfg) => engineRef.current?.updateOnlineRoom(cfg)}
        onStartOnline={() => engineRef.current?.startOnlineMatch()}
        onLeaveRoom={() => engineRef.current?.leaveOnlineRoom()}
        onReturnTitle={() => engineRef.current?.returnToTitle()}
        onQualityChange={(q) => engineRef.current?.applyQuality(q)}
      />

      {/* Live Combat HUD & Multi-Touch iPad Controls */}
      {screen === 'playing' && (
        <>
          <CombatHud
            onExit={() => {
              const mode = useGameStore.getState().mode;
              if (mode === 'online') engineRef.current?.leaveOnlineRoom();
              else engineRef.current?.returnToTitle();
            }}
            onSelectSlot={(slot) => {
              window.dispatchEvent(new KeyboardEvent('keydown', { code: slot === 0 ? 'Digit1' : 'Digit2' }));
            }}
          />
          <TouchControls touchRef={touchRef} />
        </>
      )}
    </main>
  );
}
