import { useRef, useState } from 'react';
import type { TouchInputState } from '../game/client/GameEngine';
import { useGameStore } from '../store/gameStore';

interface TouchControlsProps {
  touchRef: React.MutableRefObject<TouchInputState | null>;
}

function haptic(ms = 10): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Safari iOS ignores vibrate gracefully
  }
}

export function TouchControls({ touchRef }: TouchControlsProps) {
  const dimMode = useGameStore((s) => s.hud.dimMode);
  const dimCooldown = useGameStore((s) => s.hud.dimCooldown);
  const chargeRatio = useGameStore((s) => s.hud.chargeRatio);
  const show = useGameStore((s) => s.settings.showTouchControls);
  const canSteal = useGameStore((s) => Boolean(s.hud.stealPrompt));
  const canPickup = useGameStore((s) => Boolean(s.hud.pickupPrompt));

  const leftOrigin = useRef<{ id: number; x: number; y: number } | null>(null);
  const rightOrigin = useRef<{ id: number; x: number; y: number } | null>(null);
  const [leftZonePos, setLeftZonePos] = useState<{ x: number; y: number } | null>(null);
  const [leftKnob, setLeftKnob] = useState({ x: 0, y: 0, active: false });
  const [rightKnob, setRightKnob] = useState({ x: 0, y: 0, active: false, angleDeg: 0 });
  const [pressedBtn, setPressedBtn] = useState<string | null>(null);
  const [autoFireAim, setAutoFireAim] = useState(true);

  if (!show) return null;

  const MAX_R = 54;
  const DEADZONE = 0.14;
  const is3D = dimMode === '3D';
  const accent = is3D
    ? 'border-purple-300 bg-purple-600/75 text-white'
    : 'border-sky-300 bg-sky-500/70 text-slate-950';

  // Floating dynamic left joystick inside entire left-lower quadrant
  const onLeftStart = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (leftOrigin.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const ox = e.clientX - rect.left;
    const oy = e.clientY - rect.top;
    leftOrigin.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    setLeftZonePos({ x: ox, y: oy });
    setLeftKnob({ x: 0, y: 0, active: true });
    haptic(6);
  };

  const onLeftMove = (e: React.PointerEvent) => {
    if (!leftOrigin.current || leftOrigin.current.id !== e.pointerId) return;
    e.preventDefault();
    const dx = e.clientX - leftOrigin.current.x;
    const dy = e.clientY - leftOrigin.current.y;
    const d = Math.hypot(dx, dy);
    const clamped = Math.min(d, MAX_R);
    const nx = d > 1 ? (dx / d) * clamped : 0;
    const ny = d > 1 ? (dy / d) * clamped : 0;
    setLeftKnob({ x: nx, y: ny, active: true });
    if (touchRef.current) {
      const rx = nx / MAX_R;
      const rz = ny / MAX_R;
      touchRef.current.moveX = Math.abs(rx) > DEADZONE ? rx : 0;
      touchRef.current.moveZ = is3D && Math.abs(rz) > DEADZONE ? rz : 0;
      // Optional quick jump when flicking UP hard in 2D mode
      if (!is3D && rz < -0.82 && Math.abs(rx) < 0.55) {
        touchRef.current.jumpPressed = true;
      }
    }
  };

  const onLeftEnd = (e: React.PointerEvent) => {
    if (!leftOrigin.current || leftOrigin.current.id !== e.pointerId) return;
    leftOrigin.current = null;
    setLeftZonePos(null);
    setLeftKnob({ x: 0, y: 0, active: false });
    if (touchRef.current) {
      touchRef.current.moveX = 0;
      touchRef.current.moveZ = 0;
    }
  };

  // Smooth right 360-degree aim stick with deadzone & Railgun release support
  const onRightStart = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (rightOrigin.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    rightOrigin.current = { id: e.pointerId, x: cx, y: cy };
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    setRightKnob({ x: 0, y: 0, active: true, angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI });
    if (touchRef.current) {
      touchRef.current.aimActive = true;
      if (d > 8) {
        touchRef.current.aimX = dx / d;
        touchRef.current.aimY = -dy / d;
      }
      if (autoFireAim) {
        touchRef.current.firing = true;
        touchRef.current.shootPressed = true;
      }
    }
    haptic(6);
  };

  const onRightMove = (e: React.PointerEvent) => {
    if (!rightOrigin.current || rightOrigin.current.id !== e.pointerId) return;
    e.preventDefault();
    const dx = e.clientX - rightOrigin.current.x;
    const dy = e.clientY - rightOrigin.current.y;
    const d = Math.hypot(dx, dy);
    const clamped = Math.min(d, MAX_R);
    const nx = d > 1 ? (dx / d) * clamped : 0;
    const ny = d > 1 ? (dy / d) * clamped : 0;
    setRightKnob({ x: nx, y: ny, active: true, angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI });
    if (touchRef.current && d > 8) {
      touchRef.current.aimX = dx / d;
      touchRef.current.aimY = -dy / d;
      touchRef.current.aimActive = true;
      if (autoFireAim && d > 14) {
        if (!touchRef.current.firing) touchRef.current.shootPressed = true;
        touchRef.current.firing = true;
      }
    }
  };

  const onRightEnd = (e: React.PointerEvent) => {
    if (!rightOrigin.current || rightOrigin.current.id !== e.pointerId) return;
    rightOrigin.current = null;
    setRightKnob({ x: 0, y: 0, active: false, angleDeg: 0 });
    if (touchRef.current && autoFireAim) {
      touchRef.current.firing = false;
      touchRef.current.shootReleased = true;
    }
  };

  const tapAction = (key: string, field: keyof TouchInputState) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPressedBtn(key);
    haptic(12);
    if (touchRef.current) {
      (touchRef.current as unknown as Record<string, boolean>)[field] = true;
    }
  };

  const releaseVisual = () => setPressedBtn(null);

  const btnScale = (key: string) => (pressedBtn === key ? 'scale-95 brightness-125' : 'scale-100');

  return (
    <div
      className="game-touch-surface fixed inset-0 pointer-events-none z-20"
      style={{
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Dynamic Floating Left Joystick Zone (thumb lands anywhere in bottom-left region) */}
      <div
        className="pointer-events-auto absolute bottom-0 left-0 w-[34vw] max-w-[340px] h-[46vh] max-h-[340px] game-touch-surface"
        onPointerDown={onLeftStart}
        onPointerMove={onLeftMove}
        onPointerUp={onLeftEnd}
        onPointerCancel={onLeftEnd}
      >
        <div
          className={`absolute -translate-x-1/2 -translate-y-1/2 w-36 h-36 rounded-full border-2 flex items-center justify-center transition-opacity duration-100 ${
            leftKnob.active
              ? is3D
                ? 'border-purple-300/70 bg-purple-950/35 opacity-100'
                : 'border-sky-300/70 bg-slate-950/40 opacity-100'
              : 'border-white/25 bg-slate-950/35 opacity-80'
          }`}
          style={{
            left: leftZonePos ? leftZonePos.x : 104,
            top: leftZonePos ? leftZonePos.y : 'calc(100% - 104px)',
          }}
        >
          <span className="text-[10px] font-display font-bold tracking-widest text-white/55 absolute top-2.5">
            {is3D ? 'X / Z 移動' : '← 移動 →'}
          </span>
          {!is3D && (
            <span className="text-[9px] font-display text-sky-200/50 absolute bottom-2">
              上フリック: JUMP
            </span>
          )}
          <div
            className={`w-16 h-16 rounded-full border-2 ${accent} shadow-lg`}
            style={{ transform: `translate(${leftKnob.x}px, ${leftKnob.y}px)` }}
          />
        </div>
      </div>

      {/* Left Upper Utility Cluster: SHIFT (Hero Action) / DASH / FLATTEN */}
      <div className="pointer-events-auto absolute left-5 bottom-[210px] flex flex-col gap-2.5">
        <button
          type="button"
          onPointerDown={tapAction('shift', 'shiftPressed')}
          onPointerUp={releaseVisual}
          onPointerCancel={releaseVisual}
          className={`min-w-[104px] min-h-[56px] px-4 rounded-xl border-2 font-display text-sm font-bold tracking-wider transition-transform ${btnScale('shift')} ${
            is3D
              ? 'border-purple-200 bg-purple-600/90 text-white'
              : dimCooldown > 0
              ? 'border-slate-500 bg-slate-900/75 text-slate-300'
              : 'border-sky-200 bg-sky-600/90 text-white'
          }`}
        >
          {is3D ? '2D 復帰' : dimCooldown > 0 ? `CD ${dimCooldown.toFixed(1)}s` : '3D SHIFT'}
        </button>

        <div className="flex gap-2">
          <button
            type="button"
            onPointerDown={tapAction('dash', 'dashPressed')}
            onPointerUp={releaseVisual}
            onPointerCancel={releaseVisual}
            className={`min-w-[78px] min-h-[48px] px-3 rounded-xl border-2 border-white/35 bg-slate-900/80 text-white font-display text-xs font-bold tracking-wider transition-transform ${btnScale('dash')}`}
          >
            DASH
          </button>
          {is3D && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setPressedBtn('flatten');
                haptic(10);
                if (touchRef.current) touchRef.current.flattenHeld = true;
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                setPressedBtn(null);
                if (touchRef.current) touchRef.current.flattenHeld = false;
              }}
              onPointerCancel={() => {
                setPressedBtn(null);
                if (touchRef.current) touchRef.current.flattenHeld = false;
              }}
              className={`min-w-[82px] min-h-[48px] px-3 rounded-xl border-2 border-fuchsia-300 bg-fuchsia-800/85 text-white font-display text-xs font-bold tracking-wider transition-transform ${btnScale('flatten')}`}
            >
              極薄
            </button>
          )}
        </div>
      </div>

      {/* Right 360-degree Aim Joystick */}
      <div
        className="pointer-events-auto absolute bottom-6 right-6 w-40 h-40 rounded-full border-2 border-rose-300/45 bg-slate-950/45 flex items-center justify-center game-touch-surface"
        onPointerDown={onRightStart}
        onPointerMove={onRightMove}
        onPointerUp={onRightEnd}
        onPointerCancel={onRightEnd}
      >
        <span className="text-[10px] font-display font-bold tracking-widest text-rose-200/75 absolute top-2.5">
          {autoFireAim ? 'AIM + FIRE' : 'AIM'}
        </span>
        {rightKnob.active && (
          <div
            className="absolute w-14 h-0.5 bg-rose-300/70 origin-left pointer-events-none"
            style={{ left: '50%', top: '50%', transform: `rotate(${rightKnob.angleDeg}deg)` }}
          />
        )}
        <div
          className={`w-16 h-16 rounded-full border-2 ${
            rightKnob.active ? 'border-white bg-rose-500/85' : 'border-rose-300/80 bg-rose-950/70'
          }`}
          style={{ transform: `translate(${rightKnob.x}px, ${rightKnob.y}px)` }}
        />
      </div>

      {/* Auto-fire toggle chip right below top-right of aim pad */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setAutoFireAim((v) => !v);
          haptic(8);
        }}
        className={`pointer-events-auto absolute bottom-1 right-10 px-2.5 py-1 rounded-md border text-[10px] font-display font-bold tracking-wider ${
          autoFireAim
            ? 'border-rose-300/70 bg-rose-950/85 text-rose-100'
            : 'border-white/25 bg-slate-900/80 text-slate-300'
        }`}
      >
        照準自動射撃: {autoFireAim ? 'ON' : 'OFF'}
      </button>

      {/* Ergonomic Right Thumb Action Arc (Jump / Fire / Steal / Throw / Reload / Parry) */}
      <div className="pointer-events-auto absolute bottom-[198px] right-6 flex flex-col items-end gap-2.5">
        <div className="flex gap-2.5">
          <button
            type="button"
            onPointerDown={tapAction('parry', 'parryPressed')}
            onPointerUp={releaseVisual}
            onPointerCancel={releaseVisual}
            className={`min-w-[66px] min-h-[50px] px-2.5 rounded-xl border-2 border-yellow-300/80 bg-yellow-900/80 text-yellow-100 font-display text-xs font-bold transition-transform ${btnScale('parry')}`}
          >
            パリィ
          </button>
          <button
            type="button"
            onPointerDown={tapAction('reload', 'reloadPressed')}
            onPointerUp={releaseVisual}
            onPointerCancel={releaseVisual}
            className={`min-w-[70px] min-h-[50px] px-2.5 rounded-xl border-2 border-white/30 bg-slate-900/82 text-slate-100 font-display text-xs font-bold transition-transform ${btnScale('reload')}`}
          >
            リロード
          </button>
          <button
            type="button"
            onPointerDown={tapAction('throw', 'throwPressed')}
            onPointerUp={releaseVisual}
            onPointerCancel={releaseVisual}
            className={`min-w-[66px] min-h-[50px] px-2.5 rounded-xl border-2 border-orange-300/80 bg-orange-950/85 text-orange-100 font-display text-xs font-bold transition-transform ${btnScale('throw')}`}
          >
            投げる
          </button>
        </div>

        <div className="flex gap-2.5 items-center">
          <button
            type="button"
            onPointerDown={tapAction('steal', 'interactPressed')}
            onPointerUp={releaseVisual}
            onPointerCancel={releaseVisual}
            className={`min-w-[82px] min-h-[58px] px-3 rounded-xl border-2 font-display text-xs font-bold transition-transform ${btnScale('steal')} ${
              canSteal
                ? 'border-amber-200 bg-amber-400 text-slate-950 shadow-lg'
                : canPickup
                ? 'border-emerald-300 bg-emerald-600/90 text-white'
                : 'border-amber-300/75 bg-amber-950/85 text-amber-100'
            }`}
          >
            {canSteal ? '奪う!' : canPickup ? '拾う' : '奪う/拾う'}
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setPressedBtn('fire');
              haptic(10);
              if (touchRef.current) {
                touchRef.current.firing = true;
                touchRef.current.shootPressed = true;
              }
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              setPressedBtn(null);
              if (touchRef.current) {
                touchRef.current.firing = false;
                touchRef.current.shootReleased = true;
              }
            }}
            onPointerCancel={() => {
              setPressedBtn(null);
              if (touchRef.current) {
                touchRef.current.firing = false;
                touchRef.current.shootReleased = true;
              }
            }}
            className={`min-w-[78px] min-h-[58px] px-3 rounded-xl border-2 border-rose-200 bg-rose-600/90 text-white font-display text-xs font-bold relative overflow-hidden transition-transform ${btnScale('fire')}`}
          >
            {chargeRatio > 0.05 && (
              <div
                className="absolute inset-x-0 bottom-0 bg-cyan-300/60"
                style={{ height: `${Math.round(chargeRatio * 100)}%` }}
              />
            )}
            <span className="relative z-10">{chargeRatio > 0.05 ? 'CHARGE' : '射撃'}</span>
          </button>

          <button
            type="button"
            onPointerDown={tapAction('jump', 'jumpPressed')}
            onPointerUp={releaseVisual}
            onPointerCancel={releaseVisual}
            className={`min-w-[78px] min-h-[64px] px-3 rounded-xl border-2 border-sky-200 bg-sky-600/90 text-white font-display text-sm font-bold transition-transform ${btnScale('jump')}`}
          >
            JUMP
          </button>
        </div>
      </div>
    </div>
  );
}
