import { useEffect, useRef, useState } from 'react';
import {
  BTN_DASH,
  BTN_DIVE,
  BTN_GRAB,
  BTN_HEAVY,
  BTN_JUMP,
  BTN_LIGHT,
  BTN_REEL_IN,
  BTN_REEL_OUT,
  BTN_ROPE,
  BTN_SHOOT,
  BTN_SPECIAL,
  BTN_SURF,
  BTN_TECH,
  BTN_THROW,
  TouchControlConfig,
} from '../shared/types';
import { PaintGameEngine } from '../game/engine';

interface TouchControlsProps {
  engine: PaintGameEngine;
  config: TouchControlConfig;
  ropeActive?: boolean;
  grabbingEnemy?: boolean;
  surfing?: boolean;
  grabCdRatio?: number;
}

/**
 * Ergonomic Twin-Stick Arena Layout (zero React re-renders during drag!)
 * - Left: Large MOVE stick + Dash, Ink Dive, Rope (contextual Reel+/Reel-), Surf
 * - Right: Large 360° AIM & AUTO-FIRE stick + JUMP, 攻撃, 特殊, 強, 受身, Grab/Throw
 */
export function TouchControls({
  engine,
  config,
  ropeActive = false,
  grabbingEnemy = false,
  surfing = false,
  grabCdRatio = 0,
}: TouchControlsProps) {
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  const moveRingRef = useRef<HTMLDivElement>(null);
  const moveKnobRef = useRef<HTMLDivElement>(null);
  const aimRingRef = useRef<HTMLDivElement>(null);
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
    e.currentTarget.style.transform = 'scale(0.91)';
    syncButtons();
  };

  const handleBtnUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    activeButtons.current.delete(e.pointerId);
    e.currentTarget.style.transform = '';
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
    if (moveRingRef.current) moveRingRef.current.style.borderColor = 'rgba(255,255,255,0.75)';
    updateMove(e.clientX, e.clientY);
  };

  const updateMove = (cx: number, cy: number) => {
    const maxR = 54 * config.scale;
    const dx = cx - moveOrigin.current.x;
    const dy = cy - moveOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const deadzone = 6;
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(dy, dx);
    const kx = dist < deadzone ? 0 : Math.cos(ang) * clamped;
    const ky = dist < deadzone ? 0 : Math.sin(ang) * clamped;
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
    if (moveRingRef.current) moveRingRef.current.style.borderColor = 'rgba(255,255,255,0.28)';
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
    if (aimRingRef.current) aimRingRef.current.style.borderColor = 'rgba(255,133,102,0.95)';
    syncButtons();
    updateAim(e.clientX, e.clientY);
  };

  const updateAim = (cx: number, cy: number) => {
    const maxR = 54 * config.scale;
    const dx = cx - aimOrigin.current.x;
    const dy = cy - aimOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 8) {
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
    if (aimRingRef.current) aimRingRef.current.style.borderColor = 'rgba(255,133,102,0.55)';
    syncButtons();
    if (aimKnobRef.current) aimKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
  };

  const stickSz = Math.round(142 * config.scale);
  const btnSz = Math.round(54 * config.scale);
  const bottomPx = Math.max(18, 28 - config.offsetY);
  const edgePx = Math.max(14, 24 + config.spreadX * 0.5);

  const btnBase =
    'game-playfield-lock pointer-events-auto rounded-full font-display font-bold text-white border border-white/30 flex items-center justify-center select-none will-change-transform shadow-[0_4px_14px_rgba(0,0,0,0.35)] transition-transform duration-75';

  return (
    <div
      className="fixed inset-0 z-25 pointer-events-none safe-area-inset game-playfield-lock"
      style={{ opacity: config.opacity }}
    >
      {/* LEFT THUMB ZONE: Ergonomic MOVE Stick + compact utility arc */}
      <div
        className="absolute pointer-events-none"
        style={{
          left: `${edgePx}px`,
          bottom: `${bottomPx}px`,
          width: stickSz + btnSz * 2 + 24,
          height: stickSz + btnSz * 2 + 12,
        }}
      >
        {/* Contextual Rope Reel controls when attached */}
        {ropeActive && (
          <>
            <button
              onPointerDown={handleBtnDown(BTN_REEL_IN)}
              onPointerUp={handleBtnUp}
              onPointerCancel={handleBtnUp}
              className={`${btnBase} absolute bg-[#0284C7]/90`}
              style={{
                width: Math.round(btnSz * 0.9),
                height: Math.round(btnSz * 0.9),
                left: Math.round(stickSz * 0.04),
                top: 0,
                fontSize: Math.round(10 * config.scale),
              }}
            >
              REEL+
            </button>
            <button
              onPointerDown={handleBtnDown(BTN_REEL_OUT)}
              onPointerUp={handleBtnUp}
              onPointerCancel={handleBtnUp}
              className={`${btnBase} absolute bg-[#0369A1]/90`}
              style={{
                width: Math.round(btnSz * 0.9),
                height: Math.round(btnSz * 0.9),
                left: Math.round(stickSz * 0.04) + Math.round(btnSz * 0.98),
                top: 0,
                fontSize: Math.round(10 * config.scale),
              }}
            >
              REEL-
            </button>
          </>
        )}

        {/* Dash button (upper-right of move stick) */}
        <button
          onPointerDown={handleBtnDown(BTN_DASH)}
          onPointerUp={handleBtnUp}
          onPointerCancel={handleBtnUp}
          className={`${btnBase} absolute bg-[#0EA5E9]/82`}
          style={{
            width: btnSz,
            height: btnSz,
            left: Math.round(stickSz * 0.72),
            bottom: Math.round(stickSz * 0.94),
            fontSize: Math.round(13 * config.scale),
          }}
        >
          DASH
        </button>

        {/* Ink Dive button (above move stick) */}
        <button
          onPointerDown={handleBtnDown(BTN_DIVE)}
          onPointerUp={handleBtnUp}
          onPointerCancel={handleBtnUp}
          className={`${btnBase} absolute bg-[#1E293B]/85`}
          style={{
            width: Math.round(btnSz * 0.92),
            height: Math.round(btnSz * 0.92),
            left: Math.round(stickSz * 0.08),
            bottom: Math.round(stickSz * 0.98),
            fontSize: Math.round(12 * config.scale),
          }}
        >
          潜伏
        </button>

        {/* Rope Shoot / Release button (beside move stick upper-right) */}
        <button
          onPointerDown={handleBtnDown(BTN_ROPE)}
          onPointerUp={handleBtnUp}
          onPointerCancel={handleBtnUp}
          className={`${btnBase} absolute ${ropeActive ? 'bg-[#38BDF8]/92 text-slate-950' : 'bg-[#0891B2]/86'}`}
          style={{
            width: Math.round(btnSz * 0.92),
            height: Math.round(btnSz * 0.92),
            left: stickSz + 10,
            bottom: Math.round(stickSz * 0.42),
            fontSize: Math.round(11 * config.scale),
          }}
        >
          ROPE
        </button>

        {/* Ink Surf button (tucked beside move stick base) */}
        <button
          onPointerDown={handleBtnDown(BTN_SURF)}
          onPointerUp={handleBtnUp}
          onPointerCancel={handleBtnUp}
          className={`${btnBase} absolute ${surfing ? 'bg-[#10B981]/95' : 'bg-[#0F766E]/86'}`}
          style={{
            width: Math.round(btnSz * 0.9),
            height: Math.round(btnSz * 0.9),
            left: stickSz + 10,
            bottom: 2,
            fontSize: Math.round(11 * config.scale),
          }}
        >
          SURF
        </button>

        {/* Large MOVE Stick */}
        <div
          ref={moveRingRef}
          onPointerDown={handleMoveDown}
          onPointerMove={handleMoveMove}
          onPointerUp={handleMoveUp}
          onPointerCancel={handleMoveUp}
          className="game-playfield-lock pointer-events-auto absolute bottom-0 left-0 rounded-full bg-[#0F1419]/52 border-2 border-white/28 flex items-center justify-center"
          style={{ width: stickSz, height: stickSz }}
        >
          {/* Crosshair direction ticks */}
          <div className="absolute inset-3 rounded-full border border-dashed border-white/15 pointer-events-none" />
          <span className="absolute bottom-2 text-[10px] font-mono-tabular font-bold tracking-widest text-white/55 pointer-events-none">MOVE</span>
          <div
            ref={moveKnobRef}
            className="rounded-full bg-white/85 border-2 border-slate-900/50 shadow-lg pointer-events-none will-change-transform"
            style={{ width: Math.round(stickSz * 0.42), height: Math.round(stickSz * 0.42) }}
          />
        </div>
      </div>

      {/* RIGHT THUMB ZONE: Large Twin-Stick AIM/FIRE + 4-Button Arc */}
      <div
        className="absolute pointer-events-none"
        style={{ right: `${edgePx}px`, bottom: `${bottomPx}px`, width: stickSz + btnSz * 2 + 12, height: stickSz + btnSz + 18 }}
      >
        {/* JUMP (top-right, largest button) */}
        <button
          onPointerDown={handleBtnDown(BTN_JUMP)}
          onPointerUp={handleBtnUp}
          onPointerCancel={handleBtnUp}
          className={`${btnBase} absolute bg-[#10B981]/88`}
          style={{
            width: Math.round(btnSz * 1.18),
            height: Math.round(btnSz * 1.18),
            right: Math.round(stickSz * 0.08),
            top: 0,
            fontSize: Math.round(15 * config.scale),
          }}
        >
          JUMP
        </button>

        {/* 攻撃 Melee (upper-left arc) */}
        <button
          onPointerDown={handleBtnDown(BTN_LIGHT)}
          onPointerUp={handleBtnUp}
          onPointerCancel={handleBtnUp}
          className={`${btnBase} absolute bg-[#0066FF]/88`}
          style={{
            width: btnSz,
            height: btnSz,
            right: Math.round(stickSz * 0.88),
            top: Math.round(btnSz * 0.16),
            fontSize: Math.round(13 * config.scale),
          }}
        >
          攻撃
        </button>

        {/* 特殊 Special (left-mid arc) */}
        <button
          onPointerDown={handleBtnDown(BTN_SPECIAL)}
          onPointerUp={handleBtnUp}
          onPointerCancel={handleBtnUp}
          className={`${btnBase} absolute bg-[#A855F7]/85`}
          style={{
            width: btnSz,
            height: btnSz,
            right: stickSz + 14,
            bottom: Math.round(stickSz * 0.42),
            fontSize: Math.round(13 * config.scale),
          }}
        >
          特殊
        </button>

        {/* 受け身 Tech & Heavy combined comfortably (lower-left arc) */}
        <button
          onPointerDown={handleBtnDown(BTN_HEAVY)}
          onPointerUp={handleBtnUp}
          onPointerCancel={handleBtnUp}
          className={`${btnBase} absolute bg-[#F59E0B]/88`}
          style={{
            width: Math.round(btnSz * 0.94),
            height: Math.round(btnSz * 0.94),
            right: stickSz + btnSz + 8,
            bottom: Math.round(btnSz * 0.18),
            fontSize: Math.round(13 * config.scale),
          }}
        >
          強
        </button>

        {/* Contextual Grab / Throw button */}
        <button
          onPointerDown={handleBtnDown(grabbingEnemy ? BTN_THROW : BTN_GRAB)}
          onPointerUp={handleBtnUp}
          onPointerCancel={handleBtnUp}
          className={`${btnBase} absolute overflow-hidden ${
            grabbingEnemy ? 'bg-[#EA580C]/95 border-[#FEF08A]' : 'bg-[#B45309]/85'
          }`}
          style={{
            width: Math.round(btnSz * 0.92),
            height: Math.round(btnSz * 0.92),
            right: stickSz + btnSz + 8,
            bottom: Math.round(stickSz * 0.56),
            fontSize: Math.round(11 * config.scale),
          }}
        >
          {!grabbingEnemy && grabCdRatio > 0 && (
            <div
              className="absolute inset-x-0 bottom-0 bg-black/60 pointer-events-none"
              style={{ height: `${grabCdRatio * 100}%` }}
            />
          )}
          <span className="relative">{grabbingEnemy ? 'THROW' : 'GRAB'}</span>
        </button>

        {/* Tech Recovery (tucked right beside aim stick base) */}
        <button
          onPointerDown={handleBtnDown(BTN_TECH)}
          onPointerUp={handleBtnUp}
          onPointerCancel={handleBtnUp}
          className={`${btnBase} absolute bg-[#0F1419]/84`}
          style={{
            width: Math.round(btnSz * 0.88),
            height: Math.round(btnSz * 0.88),
            right: stickSz + 14,
            bottom: 2,
            fontSize: Math.round(11 * config.scale),
          }}
        >
          受身
        </button>

        {/* Large 360° AIM & AUTO-FIRE Stick */}
        <div
          ref={aimRingRef}
          onPointerDown={handleAimDown}
          onPointerMove={handleAimMove}
          onPointerUp={handleAimUp}
          onPointerCancel={handleAimUp}
          className="game-playfield-lock pointer-events-auto absolute bottom-0 right-0 rounded-full bg-[#FF4D2A]/24 border-2 border-[#FF8566]/55 flex items-center justify-center"
          style={{ width: stickSz, height: stickSz }}
        >
          <div className="absolute inset-3 rounded-full border border-dashed border-[#FF8566]/35 pointer-events-none" />
          <span className="absolute bottom-2 text-[10px] font-mono-tabular font-bold tracking-widest text-white/70 pointer-events-none">AIM · FIRE</span>
          <div
            ref={aimKnobRef}
            className="rounded-full bg-[#FF4D2A]/92 border-2 border-white/80 shadow-lg pointer-events-none will-change-transform"
            style={{ width: Math.round(stickSz * 0.40), height: Math.round(stickSz * 0.40) }}
          />
        </div>
      </div>
    </div>
  );
}
