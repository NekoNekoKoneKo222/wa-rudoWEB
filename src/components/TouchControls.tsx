import React, { useRef, useState } from 'react';
import { GameEngine } from '../game/engine';

interface Props {
  engineRef: React.MutableRefObject<GameEngine | null>;
  adhesionOn: boolean;
  skillCooldown: number;
  dashCooldown: number;
  canOrbit?: boolean;
  isOrbiting?: boolean;
  ragdolled?: boolean;
  canCancelSkill?: boolean;
  isPiloting?: boolean;
  canPilot?: boolean;
  hasDeviceCapsule?: boolean;
  devicesEnabled?: boolean;
}

interface FloatingStickState {
  active: boolean;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
  angle: number;
  magnitude: number;
}

const INACTIVE_STICK: FloatingStickState = {
  active: false,
  originX: 0,
  originY: 0,
  knobX: 0,
  knobY: 0,
  angle: 0,
  magnitude: 0,
};

/** iPad・スマートフォン向けフローティング・ツインスティック＋マルチタッチ操作（拡大・スクロール完全防止）。 */
export function TouchControls({
  engineRef,
  adhesionOn,
  skillCooldown,
  dashCooldown,
  canOrbit = false,
  isOrbiting = false,
  ragdolled = false,
  canCancelSkill = false,
  isPiloting = false,
  canPilot = false,
  hasDeviceCapsule = false,
  devicesEnabled = false,
}: Props) {
  const moveTouchId = useRef<number | null>(null);
  const aimTouchId = useRef<number | null>(null);
  const fireBtnTouchId = useRef<number | null>(null);
  const skillBtnTouchId = useRef<number | null>(null);

  const moveZoneRef = useRef<HTMLDivElement | null>(null);
  const aimZoneRef = useRef<HTMLDivElement | null>(null);

  const moveOriginRef = useRef({ x: 0, y: 0 });
  const aimOriginRef = useRef({ x: 0, y: 0 });
  const aimStickFiringRef = useRef(false);
  const fireBtnDownRef = useRef(false);

  const [moveStick, setMoveStick] = useState<FloatingStickState>(INACTIVE_STICK);
  const [aimStick, setAimStick] = useState<FloatingStickState>(INACTIVE_STICK);
  const [fireBtnPressed, setFireBtnPressed] = useState(false);
  const [skillBtnPressed, setSkillBtnPressed] = useState(false);

  const MAX_RADIUS = 56;
  const MOVE_DEADZONE = 0.1;
  const AIM_DEADZONE = 8;
  const AIM_AUTO_FIRE_DIST = 18;

  const syncFire = () => {
    engineRef.current?.setTouchFire(aimStickFiringRef.current || fireBtnDownRef.current);
  };

  const clampTouch = (e: React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  // --- 左：フローティング移動スティック（広いゾーンのどこを触っても即反応＆追従ベース） ---
  const handleMoveStart = (e: React.TouchEvent) => {
    clampTouch(e);
    if (moveTouchId.current !== null) return;
    const t = e.changedTouches[0];
    if (!t || !moveZoneRef.current) return;
    const rect = moveZoneRef.current.getBoundingClientRect();
    moveTouchId.current = t.identifier;
    moveOriginRef.current = { x: t.clientX, y: t.clientY };
    setMoveStick({
      active: true,
      originX: t.clientX - rect.left,
      originY: t.clientY - rect.top,
      knobX: 0,
      knobY: 0,
      angle: 0,
      magnitude: 0,
    });
    engineRef.current?.setTouchMove(0, 0);
  };

  const handleMoveMove = (e: React.TouchEvent) => {
    clampTouch(e);
    if (moveTouchId.current === null || !moveZoneRef.current) return;
    const rect = moveZoneRef.current.getBoundingClientRect();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== moveTouchId.current) continue;

      let ox = moveOriginRef.current.x;
      let oy = moveOriginRef.current.y;
      let dx = t.clientX - ox;
      let dy = t.clientY - oy;
      let dist = Math.hypot(dx, dy);

      // 大きく動かしたときはスティックの支点を指に追従させ、切り返しを瞬時にする
      if (dist > MAX_RADIUS) {
        const excess = dist - MAX_RADIUS;
        const ux = dx / dist;
        const uy = dy / dist;
        ox += ux * excess * 0.85;
        oy += uy * excess * 0.85;
        // 画面外に逃げないようゾーン内にクランプ
        const pad = 42;
        ox = Math.max(rect.left + pad, Math.min(rect.right - pad, ox));
        oy = Math.max(rect.top + pad, Math.min(rect.bottom - pad, oy));
        moveOriginRef.current = { x: ox, y: oy };
        dx = t.clientX - ox;
        dy = t.clientY - oy;
        dist = Math.hypot(dx, dy);
      }

      const scale = dist > MAX_RADIUS ? MAX_RADIUS / dist : 1;
      const kx = dx * scale;
      const ky = dy * scale;
      const rawMag = Math.min(1, dist / MAX_RADIUS);
      const angle = Math.atan2(dy, dx);

      setMoveStick({
        active: true,
        originX: ox - rect.left,
        originY: oy - rect.top,
        knobX: kx,
        knobY: ky,
        angle,
        magnitude: rawMag,
      });

      if (rawMag < MOVE_DEADZONE) {
        engineRef.current?.setTouchMove(0, 0);
      } else {
        const remapped = (rawMag - MOVE_DEADZONE) / (1 - MOVE_DEADZONE);
        engineRef.current?.setTouchMove(Math.cos(angle) * remapped, Math.sin(angle) * remapped);
      }
    }
  };

  const handleMoveEnd = (e: React.TouchEvent) => {
    clampTouch(e);
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === moveTouchId.current) {
        moveTouchId.current = null;
        setMoveStick(INACTIVE_STICK);
        engineRef.current?.setTouchMove(0, 0);
      }
    }
  };

  // --- 右：フローティング照準＆オート射撃スティック ---
  const handleAimStart = (e: React.TouchEvent) => {
    clampTouch(e);
    if (aimTouchId.current !== null) return;
    const t = e.changedTouches[0];
    if (!t || !aimZoneRef.current) return;
    const rect = aimZoneRef.current.getBoundingClientRect();
    aimTouchId.current = t.identifier;
    aimOriginRef.current = { x: t.clientX, y: t.clientY };
    aimStickFiringRef.current = false;
    setAimStick({
      active: true,
      originX: t.clientX - rect.left,
      originY: t.clientY - rect.top,
      knobX: 0,
      knobY: 0,
      angle: 0,
      magnitude: 0,
    });
  };

  const handleAimMove = (e: React.TouchEvent) => {
    clampTouch(e);
    if (aimTouchId.current === null || !aimZoneRef.current) return;
    const rect = aimZoneRef.current.getBoundingClientRect();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== aimTouchId.current) continue;

      let ox = aimOriginRef.current.x;
      let oy = aimOriginRef.current.y;
      let dx = t.clientX - ox;
      let dy = t.clientY - oy;
      let dist = Math.hypot(dx, dy);

      if (dist > MAX_RADIUS + 20) {
        const excess = dist - (MAX_RADIUS + 20);
        const ux = dx / dist;
        const uy = dy / dist;
        ox += ux * excess * 0.7;
        oy += uy * excess * 0.7;
        const pad = 42;
        ox = Math.max(rect.left + pad, Math.min(rect.right - pad, ox));
        oy = Math.max(rect.top + pad, Math.min(rect.bottom - pad, oy));
        aimOriginRef.current = { x: ox, y: oy };
        dx = t.clientX - ox;
        dy = t.clientY - oy;
        dist = Math.hypot(dx, dy);
      }

      const scale = dist > MAX_RADIUS ? MAX_RADIUS / dist : 1;
      const kx = dx * scale;
      const ky = dy * scale;
      const rawMag = Math.min(1, dist / MAX_RADIUS);
      const angle = Math.atan2(dy, dx);

      setAimStick({
        active: true,
        originX: ox - rect.left,
        originY: oy - rect.top,
        knobX: kx,
        knobY: ky,
        angle,
        magnitude: rawMag,
      });

      if (dist > AIM_DEADZONE) {
        engineRef.current?.setTouchAim(angle);
      }
      const shouldFire = dist > AIM_AUTO_FIRE_DIST;
      if (shouldFire !== aimStickFiringRef.current) {
        aimStickFiringRef.current = shouldFire;
        syncFire();
      }
    }
  };

  const handleAimEnd = (e: React.TouchEvent) => {
    clampTouch(e);
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === aimTouchId.current) {
        aimTouchId.current = null;
        aimStickFiringRef.current = false;
        setAimStick(INACTIVE_STICK);
        syncFire();
        engineRef.current?.setTouchAim(null);
      }
    }
  };

  const handleFireBtnStart = (e: React.TouchEvent) => {
    clampTouch(e);
    const t = e.changedTouches[0];
    if (!t) return;
    fireBtnTouchId.current = t.identifier;
    fireBtnDownRef.current = true;
    setFireBtnPressed(true);
    syncFire();
  };

  const handleFireBtnEnd = (e: React.TouchEvent) => {
    clampTouch(e);
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === fireBtnTouchId.current) {
        fireBtnTouchId.current = null;
        fireBtnDownRef.current = false;
        setFireBtnPressed(false);
        syncFire();
      }
    }
  };

  const handleSkillBtnStart = (e: React.TouchEvent) => {
    clampTouch(e);
    const t = e.changedTouches[0];
    if (!t) return;
    skillBtnTouchId.current = t.identifier;
    setSkillBtnPressed(true);
    engineRef.current?.setTouchSkill(true);
  };

  const handleSkillBtnEnd = (e: React.TouchEvent) => {
    clampTouch(e);
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === skillBtnTouchId.current) {
        skillBtnTouchId.current = null;
        setSkillBtnPressed(false);
        engineRef.current?.setTouchSkill(false);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 pointer-events-none z-20 game-surface select-none"
      onContextMenu={(e) => e.preventDefault()}
      style={{
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      {/* 操縦モード専用 iPad コントロール */}
      {isPiloting ? (
        <>
          <div className="pointer-events-auto fixed left-6 bottom-8 flex flex-col items-center gap-2 game-surface">
            <button
              type="button"
              className="h-16 w-20 rounded-xl border border-amber-300/80 bg-amber-500/80 text-xs font-black text-slate-950 shadow-lg active:scale-95"
              onTouchStart={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchPilotThrust(1);
              }}
              onTouchEnd={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchPilotThrust(0);
              }}
              onTouchCancel={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchPilotThrust(0);
              }}
            >
              前進 ▲
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="h-16 w-20 rounded-xl border border-cyan-300/70 bg-slate-900/85 text-xs font-bold text-cyan-200 active:scale-95"
                onTouchStart={(e) => {
                  clampTouch(e);
                  engineRef.current?.setTouchPilotTurn(-1);
                }}
                onTouchEnd={(e) => {
                  clampTouch(e);
                  engineRef.current?.setTouchPilotTurn(0);
                }}
                onTouchCancel={(e) => {
                  clampTouch(e);
                  engineRef.current?.setTouchPilotTurn(0);
                }}
              >
                ◀ 左旋回
              </button>
              <button
                type="button"
                className="h-16 w-20 rounded-xl border border-cyan-300/70 bg-slate-900/85 text-xs font-bold text-cyan-200 active:scale-95"
                onTouchStart={(e) => {
                  clampTouch(e);
                  engineRef.current?.setTouchPilotTurn(1);
                }}
                onTouchEnd={(e) => {
                  clampTouch(e);
                  engineRef.current?.setTouchPilotTurn(0);
                }}
                onTouchCancel={(e) => {
                  clampTouch(e);
                  engineRef.current?.setTouchPilotTurn(0);
                }}
              >
                右旋回 ▶
              </button>
            </div>
            <button
              type="button"
              className="h-16 w-20 rounded-xl border border-slate-500/80 bg-slate-900/85 text-xs font-bold text-slate-200 active:scale-95"
              onTouchStart={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchPilotThrust(-1);
              }}
              onTouchEnd={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchPilotThrust(0);
              }}
              onTouchCancel={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchPilotThrust(0);
              }}
            >
              逆噴射 ▼
            </button>
          </div>

          <div className="pointer-events-auto fixed right-6 bottom-10 flex flex-col items-end gap-3 game-surface">
            <button
              type="button"
              className="h-16 w-28 rounded-xl border border-rose-300/80 bg-rose-500/80 text-xs font-black text-white shadow-lg active:scale-95"
              onTouchStart={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchPilotBrake(true);
              }}
              onTouchEnd={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchPilotBrake(false);
              }}
              onTouchCancel={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchPilotBrake(false);
              }}
            >
              緊急減速
            </button>
            <button
              type="button"
              className="h-14 w-28 rounded-xl border border-amber-300/80 bg-amber-400/90 text-xs font-black text-slate-950 shadow-lg active:scale-95"
              onTouchStart={(e) => {
                clampTouch(e);
                engineRef.current?.triggerPilotToggle();
              }}
              onTouchEnd={clampTouch}
              onTouchCancel={clampTouch}
            >
              操縦終了
            </button>
          </div>
        </>
      ) : (
        <>
      {/* 左エリア：どこを触れても即追従する移動スティック */}
      <div
        ref={moveZoneRef}
        className="pointer-events-auto absolute left-0 bottom-0 w-[44%] h-[58%] md:w-[38%] md:h-[62%] game-surface"
        onTouchStart={handleMoveStart}
        onTouchMove={handleMoveMove}
        onTouchEnd={handleMoveEnd}
        onTouchCancel={handleMoveEnd}
      >
        {/* 未タッチ時のガイドリング */}
        {!moveStick.active && (
          <div className="absolute bottom-7 left-7 md:bottom-11 md:left-11 w-32 h-32 md:w-40 md:h-40 rounded-full bg-slate-900/35 border border-sky-300/30 flex items-center justify-center pointer-events-none">
            <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-sky-400/40 border-2 border-sky-200/60" />
            <span className="absolute -bottom-5 text-[10px] md:text-[11px] font-bold tracking-wider text-sky-200/65">
              移動
            </span>
          </div>
        )}

        {/* アクティブ時のフローティングスティック */}
        {moveStick.active && (
          <div
            className="absolute w-36 h-36 md:w-44 md:h-44 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-950/45 border-2 border-sky-300/55 shadow-[0_0_24px_rgba(56,189,248,0.22)] flex items-center justify-center pointer-events-none"
            style={{ left: moveStick.originX, top: moveStick.originY }}
          >
            <div
              className="w-16 h-16 md:w-[72px] md:h-[72px] rounded-full bg-sky-400/80 border-2 border-white/90 shadow-lg"
              style={{ transform: `translate(${moveStick.knobX}px, ${moveStick.knobY}px)` }}
            />
          </div>
        )}
      </div>

      {/* 右エリア：照準＆オート射撃のフローティングスティック */}
      <div
        ref={aimZoneRef}
        className="pointer-events-auto absolute right-0 bottom-0 w-[44%] h-[58%] md:w-[38%] md:h-[62%] game-surface"
        onTouchStart={handleAimStart}
        onTouchMove={handleAimMove}
        onTouchEnd={handleAimEnd}
        onTouchCancel={handleAimEnd}
      >
        {!aimStick.active && (
          <div className="absolute bottom-7 right-7 md:bottom-11 md:right-11 w-32 h-32 md:w-40 md:h-40 rounded-full bg-slate-900/35 border border-amber-300/30 flex items-center justify-center pointer-events-none">
            <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-amber-400/40 border-2 border-amber-200/60" />
            <span className="absolute -bottom-5 text-[10px] md:text-[11px] font-bold tracking-wider text-amber-200/65">
              照準・射撃
            </span>
          </div>
        )}

        {aimStick.active && (
          <div
            className={`absolute w-36 h-36 md:w-44 md:h-44 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 flex items-center justify-center pointer-events-none transition-colors ${
              aimStickFiringRef.current
                ? 'bg-amber-950/35 border-amber-300/85 shadow-[0_0_28px_rgba(251,191,36,0.35)]'
                : 'bg-slate-950/45 border-amber-300/50'
            }`}
            style={{ left: aimStick.originX, top: aimStick.originY }}
          >
            {aimStick.magnitude > 0.16 && (
              <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                style={{ transform: `rotate(${aimStick.angle}rad)` }}
              >
                <div className="w-3 h-3 rounded-full bg-amber-200 shadow-[0_0_8px_#fde047] translate-x-[68px] md:translate-x-[82px]" />
              </div>
            )}
            <div
              className={`w-16 h-16 md:w-[72px] md:h-[72px] rounded-full border-2 border-white/90 shadow-lg ${
                aimStickFiringRef.current ? 'bg-amber-400/95' : 'bg-amber-400/75'
              }`}
              style={{ transform: `translate(${aimStick.knobX}px, ${aimStick.knobY}px)` }}
            />
          </div>
        )}
      </div>

      {/* アクションボタン群：右親指で押しやすくスティックと干渉しない円弧配置 */}
      <div className="pointer-events-none absolute right-5 bottom-[168px] md:right-8 md:bottom-[218px] flex flex-col items-end gap-3 game-surface">
        {ragdolled && (
          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              type="button"
              className="h-12 rounded-xl border border-cyan-200 bg-cyan-500/85 px-4 text-xs font-bold text-slate-950 shadow-lg active:scale-95"
              onTouchStart={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchSurfaceGrab(true);
              }}
              onTouchEnd={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchSurfaceGrab(false);
              }}
              onTouchCancel={(e) => {
                clampTouch(e);
                engineRef.current?.setTouchSurfaceGrab(false);
              }}
            >
              つかむ
            </button>
            <button
              type="button"
              className="h-12 rounded-xl border border-amber-200 bg-amber-400/90 px-4 text-xs font-bold text-slate-950 shadow-lg active:scale-95"
              onTouchStart={(e) => {
                clampTouch(e);
                engineRef.current?.triggerEmergencyThrust();
              }}
              onTouchEnd={clampTouch}
              onTouchCancel={clampTouch}
            >
              緊急噴射
            </button>
          </div>
        )}
        {(canPilot || hasDeviceCapsule || devicesEnabled) && (
          <div className="pointer-events-auto flex items-center gap-2">
            {canPilot && (
              <button
                type="button"
                className="h-12 rounded-xl border border-amber-200 bg-amber-400/90 px-3.5 text-xs font-black text-slate-950 shadow-lg active:scale-95"
                onTouchStart={(e) => {
                  clampTouch(e);
                  engineRef.current?.triggerPilotToggle();
                }}
                onTouchEnd={clampTouch}
                onTouchCancel={clampTouch}
              >
                操縦開始
              </button>
            )}
            {hasDeviceCapsule && (
              <>
                <button
                  type="button"
                  className="h-12 rounded-xl border border-cyan-200 bg-cyan-500/85 px-3.5 text-xs font-black text-slate-950 shadow-lg active:scale-95"
                  onTouchStart={(e) => {
                    clampTouch(e);
                    engineRef.current?.triggerPlaceDevice();
                  }}
                  onTouchEnd={clampTouch}
                  onTouchCancel={clampTouch}
                >
                  設備設置
                </button>
                <button
                  type="button"
                  className="h-12 rounded-xl border border-slate-400/80 bg-slate-900/85 px-3 text-xs font-bold text-slate-100 active:scale-95"
                  onTouchStart={(e) => {
                    clampTouch(e);
                    engineRef.current?.triggerCycleDeviceSlot();
                  }}
                  onTouchEnd={clampTouch}
                  onTouchCancel={clampTouch}
                >
                  枠切替
                </button>
              </>
            )}
            {devicesEnabled && (
              <button
                type="button"
                className="h-12 rounded-xl border border-sky-300/70 bg-slate-900/80 px-3 text-xs font-bold text-sky-200 active:scale-95"
                onTouchStart={(e) => {
                  clampTouch(e);
                  engineRef.current?.triggerToggleDeviceActive();
                }}
                onTouchEnd={clampTouch}
                onTouchCancel={clampTouch}
              >
                稼働切替
              </button>
            )}
          </div>
        )}
        <div className="pointer-events-auto flex items-center gap-2.5 md:gap-3.5">
          <button
            type="button"
            className={`w-[72px] h-14 md:w-20 md:h-16 rounded-xl text-[11px] md:text-xs font-bold border active:scale-95 transition-all ${
              isOrbiting
                ? 'bg-cyan-300 border-white text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.65)]'
                : canOrbit
                  ? 'bg-sky-500/80 border-cyan-100 text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.45)]'
                  : 'bg-slate-900/60 border-slate-600/60 text-slate-400'
            }`}
            onTouchStart={(e) => {
              clampTouch(e);
              engineRef.current?.triggerOrbitToggle();
            }}
            onTouchEnd={clampTouch}
            onTouchCancel={clampTouch}
          >
            {isOrbiting ? 'RELEASE' : 'ORBIT'}
          </button>
          <button
            type="button"
            className={`w-[72px] h-14 md:w-20 md:h-16 rounded-xl text-xs md:text-sm font-bold border active:scale-95 transition-transform ${
              adhesionOn
                ? 'bg-sky-500/85 border-sky-200 text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.35)]'
                : 'bg-slate-900/75 border-slate-500/80 text-slate-100'
            }`}
            onTouchStart={(e) => {
              clampTouch(e);
              engineRef.current?.triggerToggleAdhesion();
            }}
            onTouchEnd={clampTouch}
            onTouchCancel={clampTouch}
          >
            吸着
          </button>
          <button
            type="button"
            className="w-[72px] h-14 md:w-20 md:h-16 rounded-xl text-xs md:text-sm font-bold bg-slate-900/75 border border-slate-400/70 text-slate-100 active:scale-95 transition-transform disabled:opacity-40"
            onTouchStart={(e) => {
              clampTouch(e);
              if (dashCooldown <= 0.05) engineRef.current?.triggerDash();
            }}
            onTouchEnd={clampTouch}
            onTouchCancel={clampTouch}
            disabled={dashCooldown > 0.05}
          >
            {dashCooldown > 0.05 ? `${dashCooldown.toFixed(1)}` : 'ダッシュ'}
          </button>
          <button
            type="button"
            className="w-[72px] h-14 md:w-20 md:h-16 rounded-xl text-xs md:text-sm font-bold bg-slate-900/75 border border-emerald-300/60 text-emerald-100 active:scale-95 transition-transform"
            onTouchStart={(e) => {
              clampTouch(e);
              engineRef.current?.triggerJump();
            }}
            onTouchEnd={clampTouch}
            onTouchCancel={clampTouch}
          >
            ジャンプ
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5 md:gap-3.5">
          <button
            type="button"
            className={`w-[78px] h-14 md:w-24 md:h-16 rounded-xl text-xs md:text-sm font-bold border transition-transform disabled:opacity-45 ${
              canCancelSkill
                ? 'bg-indigo-400/90 border-indigo-100 text-slate-950 shadow-[0_0_16px_rgba(129,140,248,0.5)]'
                : skillBtnPressed
                  ? 'scale-95 bg-amber-300 border-white text-slate-950'
                  : 'bg-amber-500/85 border-amber-200 text-slate-950'
            }`}
            onTouchStart={(e) => {
              if (!canCancelSkill && skillCooldown > 0.05) {
                clampTouch(e);
                return;
              }
              handleSkillBtnStart(e);
            }}
            onTouchEnd={handleSkillBtnEnd}
            onTouchCancel={handleSkillBtnEnd}
            disabled={!canCancelSkill && skillCooldown > 0.05}
          >
            {canCancelSkill ? '観測解除' : skillCooldown > 0.05 ? `${skillCooldown.toFixed(0)}秒` : 'スキル'}
          </button>
          <button
            type="button"
            className={`w-[78px] h-14 md:w-24 md:h-16 rounded-xl text-xs md:text-sm font-bold border transition-transform ${
              fireBtnPressed
                ? 'scale-95 bg-rose-400 border-white text-white'
                : 'bg-rose-500/85 border-rose-200 text-white'
            }`}
            onTouchStart={handleFireBtnStart}
            onTouchEnd={handleFireBtnEnd}
            onTouchCancel={handleFireBtnEnd}
          >
            攻撃
          </button>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
