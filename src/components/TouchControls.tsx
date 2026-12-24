import { useEffect, useRef, useState } from 'react';
import {
  BTN_DASH,
  BTN_DIVE,
  BTN_HEAVY,
  BTN_JUMP,
  BTN_LIGHT,
  BTN_SHOOT,
  BTN_SPECIAL,
  BTN_TECH,
  TouchControlConfig,
} from '../shared/types';
import { PaintGameEngine } from '../game/engine';

interface TouchControlsProps {
  engine: PaintGameEngine;
  config: TouchControlConfig;
}

export function TouchControls({ engine, config }: TouchControlsProps) {
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  // Use refs for ZERO-React-render 60/120Hz virtual stick tracking on iPad!
  const moveKnobRef = useRef<HTMLDivElement>(null);
  const aimKnobRef = useRef<HTMLDivElement>(null);
  const movePtrId = useRef<number | null>(null);
  const aimPtrId = useRef<number | null>(null);
  const moveOrigin = useRef({ x: 0, y: 0 });
  const aimOrigin = useRef({ x: 0, y: 0 });
  const activeButtons = useRef<Map<number, number>>(new Map());

  useEffect(() => {
    const detected =
      typeof window !== 'undefined' &&
      (navigator.maxTouchPoints > 0 ||
        window.matchMedia?.('(pointer: coarse)').matches ||
        /iPad|iPhone|iPod|Android/i.test(navigator.userAgent));
    setIsTouchDevice(detected);
  }, []);

  // Ensure stuck buttons are cleared on unmount
  useEffect(() => {
    return () => {
      engine.touchMoveX = 0;
      engine.touchMoveY = 0;
      engine.touchAimActive = false;
      engine.touchButtons = 0;
    };
  }, [engine]);

  const visible = config.enabled === 'ON' || (config.enabled === 'AUTO' && isTouchDevice);
  if (!visible) return null;

  const syncButtons = () => {
    let mask = 0;
    for (const bit of activeButtons.current.values()) mask |= bit;
    engine.touchButtons = mask;
  };

  const handleBtnDown = (bit: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    engine.audio.unlock();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* noop */ }
    activeButtons.current.set(e.pointerId, bit);
    syncButtons();
  };

  const handleBtnUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    activeButtons.current.delete(e.pointerId);
    syncButtons();
  };

  const handleMoveDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    engine.audio.unlock();
    if (movePtrId.current !== null) return;
    movePtrId.current = e.pointerId;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* noop */ }
    const rect = e.currentTarget.getBoundingClientRect();
    moveOrigin.current = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    updateMove(e.clientX, e.clientY);
  };

  const updateMove = (cx: number, cy: number) => {
    const maxR = 46 * config.scale;
    const dx = cx - moveOrigin.current.x;
    const dy = cy - moveOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    engine.touchMoveX = maxR > 0 ? Math.max(-1, Math.min(1, kx / maxR)) : 0;
    engine.touchMoveY = maxR > 0 ? Math.max(-1, Math.min(1, ky / maxR)) : 0;
    if (moveKnobRef.current) {
      moveKnobRef.current.style.transform = `translate3d(${kx}px, ${ky}px, 0)`;
    }
  };

  const handleMoveMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== movePtrId.current) return;
    e.preventDefault();
    updateMove(e.clientX, e.clientY);
  };

  const handleMoveUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== movePtrId.current) return;
    e.preventDefault();
    movePtrId.current = null;
    engine.touchMoveX = 0;
    engine.touchMoveY = 0;
    if (moveKnobRef.current) moveKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
  };

  const handleAimDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    engine.audio.unlock();
    if (aimPtrId.current !== null) return;
    aimPtrId.current = e.pointerId;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* noop */ }
    const rect = e.currentTarget.getBoundingClientRect();
    aimOrigin.current = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    engine.touchAimActive = true;
    activeButtons.current.set(e.pointerId, BTN_SHOOT);
    syncButtons();
    updateAim(e.clientX, e.clientY);
  };

  const updateAim = (cx: number, cy: number) => {
    const maxR = 40 * config.scale;
    const dx = cx - aimOrigin.current.x;
    const dy = cy - aimOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 6) {
      engine.touchAimAngle = Math.atan2(dy, dx);
    }
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    if (aimKnobRef.current) {
      aimKnobRef.current.style.transform = `translate3d(${kx}px, ${ky}px, 0)`;
    }
  };

  const handleAimMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== aimPtrId.current) return;
    e.preventDefault();
    updateAim(e.clientX, e.clientY);
  };

  const handleAimUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== aimPtrId.current) return;
    e.preventDefault();
    aimPtrId.current = null;
    engine.touchAimActive = false;
    activeButtons.current.delete(e.pointerId);
    syncButtons();
    if (aimKnobRef.current) aimKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
  };

  const sz = Math.round(52 * config.scale);
  const stickSz = Math.round(126 * config.scale);
  const bottomPx = Math.max(16, 26 - config.offsetY);
  const edgePx = Math.max(12, 22 + config.spreadX * 0.5);

  const actionBtnClass =
    'game-playfield-lock rounded-full font-display font-bold text-white border border-white/30 active:scale-95 flex items-center justify-center select-none will-change-transform';

  return (
    <div
      className="fixed inset-0 z-25 pointer-events-none safe-area-inset game-playfield-lock"
      style={{ opacity: config.opacity }}
    >
      {/* LEFT: Virtual Movement Stick + Dive/Dash */}
      <div
        className="absolute flex items-end gap-3 pointer-events-none"
        style={{ left: `${edgePx}px`, bottom: `${bottomPx}px` }}
      >
        <div
          onPointerDown={handleMoveDown}
          onPointerMove={handleMoveMove}
          onPointerUp={handleMoveUp}
          onPointerCancel={handleMoveUp}
          className="game-playfield-lock pointer-events-auto rounded-full bg-[#0F1419]/55 border-2 border-white/25 relative flex items-center justify-center"
          style={{ width: stickSz, height: stickSz }}
        >
          <div
            ref={moveKnobRef}
            className="rounded-full bg-white/80 shadow-md pointer-events-none will-change-transform"
            style={{ width: Math.round(stickSz * 0.42), height: Math.round(stickSz * 0.42) }}
          />
        </div>

        <div className="flex flex-col gap-2 pointer-events-none mb-1">
          <button
            onPointerDown={handleBtnDown(BTN_DIVE)}
            onPointerUp={handleBtnUp}
            onPointerCancel={handleBtnUp}
            className={`${actionBtnClass} pointer-events-auto bg-[#0F1419]/75`}
            style={{ width: Math.round(sz * 0.88), height: Math.round(sz * 0.88), fontSize: Math.round(12 * config.scale) }}
          >
            潜伏
          </button>
          <button
            onPointerDown={handleBtnDown(BTN_DASH)}
            onPointerUp={handleBtnUp}
            onPointerCancel={handleBtnUp}
            className={`${actionBtnClass} pointer-events-auto bg-[#0EA5E9]/80`}
            style={{ width: Math.round(sz * 0.88), height: Math.round(sz * 0.88), fontSize: Math.round(12 * config.scale) }}
          >
            DASH
          </button>
        </div>
      </div>

      {/* RIGHT: Aim Stick (hold = shoot!) + Action Cluster */}
      <div
        className="absolute flex items-end gap-3 pointer-events-none"
        style={{ right: `${edgePx}px`, bottom: `${bottomPx}px` }}
      >
        <div className="grid grid-cols-3 gap-2 items-center pointer-events-none">
          <button
            onPointerDown={handleBtnDown(BTN_TECH)}
            onPointerUp={handleBtnUp}
            onPointerCancel={handleBtnUp}
            className={`${actionBtnClass} pointer-events-auto bg-[#0F1419]/78`}
            style={{ width: sz, height: sz, fontSize: Math.round(12 * config.scale) }}
          >
            受け身
          </button>
          <button
            onPointerDown={handleBtnDown(BTN_SPECIAL)}
            onPointerUp={handleBtnUp}
            onPointerCancel={handleBtnUp}
            className={`${actionBtnClass} pointer-events-auto bg-[#A855F7]/85`}
            style={{ width: sz, height: sz, fontSize: Math.round(12 * config.scale) }}
          >
            特殊
          </button>
          <button
            onPointerDown={handleBtnDown(BTN_JUMP)}
            onPointerUp={handleBtnUp}
            onPointerCancel={handleBtnUp}
            className={`${actionBtnClass} pointer-events-auto bg-[#10B981]/88`}
            style={{ width: Math.round(sz * 1.12), height: Math.round(sz * 1.12), fontSize: Math.round(14 * config.scale) }}
          >
            JUMP
          </button>

          <button
            onPointerDown={handleBtnDown(BTN_HEAVY)}
            onPointerUp={handleBtnUp}
            onPointerCancel={handleBtnUp}
            className={`${actionBtnClass} pointer-events-auto bg-[#F59E0B]/88`}
            style={{ width: sz, height: sz, fontSize: Math.round(13 * config.scale) }}
          >
            強
          </button>
          <button
            onPointerDown={handleBtnDown(BTN_LIGHT)}
            onPointerUp={handleBtnUp}
            onPointerCancel={handleBtnUp}
            className={`${actionBtnClass} pointer-events-auto bg-[#0066FF]/88`}
            style={{ width: sz, height: sz, fontSize: Math.round(13 * config.scale) }}
          >
            攻撃
          </button>
          <button
            onPointerDown={handleBtnDown(BTN_SHOOT)}
            onPointerUp={handleBtnUp}
            onPointerCancel={handleBtnUp}
            className={`${actionBtnClass} pointer-events-auto bg-[#FF4D2A]/90`}
            style={{ width: Math.round(sz * 1.12), height: Math.round(sz * 1.12), fontSize: Math.round(14 * config.scale) }}
          >
            射撃
          </button>
        </div>

        {/* Dedicated Aim & Auto-Fire Stick */}
        <div
          onPointerDown={handleAimDown}
          onPointerMove={handleAimMove}
          onPointerUp={handleAimUp}
          onPointerCancel={handleAimUp}
          className="game-playfield-lock pointer-events-auto rounded-full bg-[#FF4D2A]/25 border-2 border-[#FF8566]/60 relative flex items-center justify-center"
          style={{ width: Math.round(stickSz * 0.86), height: Math.round(stickSz * 0.86) }}
        >
          <span className="absolute top-1.5 text-[9px] font-mono-tabular text-white/75 pointer-events-none">AIM</span>
          <div
            ref={aimKnobRef}
            className="rounded-full bg-[#FF4D2A]/90 border border-white/70 pointer-events-none will-change-transform"
            style={{ width: Math.round(stickSz * 0.34), height: Math.round(stickSz * 0.34) }}
          />
        </div>
      </div>
    </div>
  );
}
