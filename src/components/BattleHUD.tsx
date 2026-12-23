import { useRef } from 'react';
import { Pencil, Swords, Eraser, LogOut, ArrowUp, Eye } from 'lucide-react';
import {
  DRAWING_TYPE_INFO,
  DrawingType,
  GameSnapshot,
  PlayerState,
} from '../../shared/types';
import { WEAPONS } from '../../shared/weapons';
import { ELEMENTS } from '../../shared/elements';
import { WeaponIcon } from './WeaponIcon';

interface BattleHUDProps {
  snapshot: GameSnapshot | null;
  selfPlayer: PlayerState | null;
  drawMode: boolean;
  drawType: DrawingType;
  showTouchControls: boolean;
  drawErrorMsg: string | null;
  modeToast: string | null;
  isSpectator?: boolean;
  isPractice?: boolean;
  onToggleDrawMode: () => void;
  onSelectDrawType: (t: DrawingType) => void;
  onExitMatch: () => void;
  onTouchMove: (dir: { left: boolean; right: boolean }) => void;
  onTouchJump: (pressed: boolean) => void;
  onTouchDash: () => void;
  onTouchAttack: (holding: boolean) => void;
  onTouchSkill: () => void;
  onTouchEraser: () => void;
  onTouchElement: (slot: 0 | 1) => void;
}

const DRAW_TYPES: Array<{ id: DrawingType; key: string }> = [
  { id: 'line', key: 'Z' },
  { id: 'wall', key: 'X' },
  { id: 'spike', key: 'C' },
  { id: 'spring', key: 'V' },
  { id: 'oneway', key: 'B' },
];

export function BattleHUD({
  snapshot,
  selfPlayer,
  drawMode,
  drawType,
  showTouchControls,
  drawErrorMsg,
  modeToast,
  isSpectator = false,
  isPractice = false,
  onToggleDrawMode,
  onSelectDrawType,
  onExitMatch,
  onTouchMove,
  onTouchJump,
  onTouchDash,
  onTouchAttack,
  onTouchSkill,
  onTouchEraser,
  onTouchElement,
}: BattleHUDProps) {
  const joyOrigin = useRef<{ x: number; y: number } | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);

  if (!snapshot) return null;

  const mins = Math.floor(snapshot.timeRemaining / 60);
  const secs = Math.floor(snapshot.timeRemaining % 60);
  const timeText = isPractice ? 'PRACTICE' : `${mins}:${secs.toString().padStart(2, '0')}`;

  const weapon = selfPlayer ? WEAPONS[selfPlayer.weapon] : null;
  const el0 = selfPlayer ? ELEMENTS[selfPlayer.elements[0]] : null;
  const el1 = selfPlayer ? ELEMENTS[selfPlayer.elements[1]] : null;

  const handleJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    updateJoy(t.clientX, t.clientY);
  };
  const handleJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!joyOrigin.current) return;
    const t = e.changedTouches[0];
    updateJoy(t.clientX, t.clientY);
  };
  const handleJoyEnd = () => {
    joyOrigin.current = null;
    if (knobRef.current) knobRef.current.style.transform = 'translate(0px, 0px)';
    onTouchMove({ left: false, right: false });
  };
  const updateJoy = (cx: number, cy: number) => {
    if (!joyOrigin.current) return;
    const dx = cx - joyOrigin.current.x;
    const maxR = 42;
    const clampedX = Math.max(-maxR, Math.min(maxR, dx));
    const dy = Math.max(-24, Math.min(24, cy - joyOrigin.current.y));
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${clampedX}px, ${dy}px)`;
    }
    onTouchMove({ left: dx < -14, right: dx > 14 });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Bar: Timer/Score & Kill Log */}
      <div className="flex items-start justify-between gap-2">
        {/* Left: Player KO / Mode Score / Exit */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-sm border border-[#F2F0E6]/40 bg-[#122A20]/84 px-3 py-1.5 text-xs">
          <button
            type="button"
            onClick={onExitMatch}
            className="flex cursor-pointer items-center gap-1 text-[#F2F0E6]/85 hover:text-[#F7D560]"
            title="退出"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{isPractice ? '終了' : '退出'}</span>
          </button>
          <span className="h-3 w-px bg-[#F2F0E6]/25" />
          {isSpectator ? (
            <span className="inline-flex items-center gap-1 text-[#72CCF0]">
              <Eye className="h-3.5 w-3.5" />
              観戦モード
            </span>
          ) : (
            <span className="font-mono tabular-nums text-[#F7D560]">
              KO {selfPlayer?.stats.kos ?? 0}
            </span>
          )}
          {(snapshot.mode === 'team' || snapshot.mode === 'domination') && (
            <>
              <span className="h-3 w-px bg-[#F2F0E6]/25" />
              <span className="font-mono tabular-nums text-[#F2F0E6]">
                W {Math.round(snapshot.teamScores[0])}
              </span>
              <span className="text-[#F2F0E6]/50">-</span>
              <span className="font-mono tabular-nums text-[#F7D560]">
                Y {Math.round(snapshot.teamScores[1])}
              </span>
            </>
          )}
        </div>

        {/* Center: Clock, Mode Toast & Active Event */}
        <div className="flex flex-col items-center gap-1">
          <div className="rounded-sm border border-[#F2F0E6]/50 bg-[#122A20]/88 px-4 py-1 font-mono text-base font-bold tracking-wider text-[#F2F0E6] tabular-nums sm:text-lg">
            {timeText}
          </div>
          {isPractice && (
            <div className="rounded-sm border border-[#88DE9D]/55 bg-[#122A20]/88 px-3 py-0.5 text-[11px] text-[#D8FBE0]">
              右クリック長押し / Q・Tab で「描画⇄戦闘」即切替 · ホイールで種類変更 · Fで消去
            </div>
          )}
          {modeToast && (
            <div className="rounded-sm border border-[#F7D560]/80 bg-[#183326]/95 px-3 py-0.5 text-xs font-bold text-[#FFF6CF]">
              {modeToast}
            </div>
          )}
          {snapshot.activeEvent && (
            <div className="rounded-sm border border-[#F7D560]/70 bg-[#1A3528]/90 px-3 py-0.5 text-xs font-semibold text-[#F7D560]">
              {snapshot.activeEvent.label} · {snapshot.activeEvent.description}
            </div>
          )}
          {drawErrorMsg && (
            <div className="rounded-sm border border-[#EF6F6C]/70 bg-[#2E1A18]/90 px-3 py-0.5 text-xs text-[#FFD4D2]">
              {drawErrorMsg}
            </div>
          )}
        </div>

        {/* Right: Mini Kill Log */}
        <div className="hidden w-52 flex-col items-end gap-1 sm:flex">
          {snapshot.killLog.slice(-3).map((entry) => (
            <div
              key={entry.id}
              className="truncate rounded-sm border border-[#F2F0E6]/20 bg-[#10251C]/78 px-2.5 py-0.5 text-[11px]"
            >
              <span style={{ color: entry.killerColor }}>{entry.killerName}</span>
              <span className="mx-1 text-[#F2F0E6]/55">[{entry.weaponLabel}]</span>
              <span style={{ color: entry.victimColor }}>{entry.victimName}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Countdown Overlay */}
      {snapshot.phase === 'countdown' && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div
            className="chalk-title-shadow text-7xl font-bold text-[#F7D560] sm:text-9xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {snapshot.countdownTimer > 0.6 ? Math.ceil(snapshot.countdownTimer) : 'DRAW!'}
          </div>
        </div>
      )}

      {/* Respawn Message */}
      {!isSpectator && snapshot.phase === 'playing' && selfPlayer && !selfPlayer.alive && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="rounded-sm border-2 border-[#F2F0E6]/60 bg-[#122A20]/88 px-6 py-3 text-center">
            <div className="text-2xl font-bold text-[#EF6F6C]" style={{ fontFamily: 'var(--font-display)' }}>
              {selfPlayer.eliminated ? '観戦中（ELIMINATED）' : 'KO!'}
            </div>
            {!selfPlayer.eliminated && (
              <div className="mt-1 font-mono text-sm tabular-nums text-[#F2F0E6]">
                リスポーンまで {Math.max(0, selfPlayer.respawnTimer).toFixed(1)}s
              </div>
            )}
          </div>
        </div>
      )}

      {/* Spectator Footer */}
      {isSpectator ? (
        <div className="pointer-events-auto mx-auto flex items-center gap-3 rounded-sm border border-[#72CCF0]/60 bg-[#10251C]/90 px-4 py-2 text-xs text-[#E4F6FF]">
          <Eye className="h-4 w-4 text-[#72CCF0]" />
          <span>観戦中 · 参加者 {snapshot.players.length}名</span>
          <button
            type="button"
            onClick={onExitMatch}
            className="chalk-btn cursor-pointer rounded-sm px-3 py-1 text-xs font-semibold"
          >
            観戦を終了
          </button>
        </div>
      ) : (
        /* Bottom Area: Touch Controls (if enabled) + Compact Chalk Status Strip */
        <div className="flex flex-col gap-2">
          {/* Touch Controls Row for iPad/Mobile */}
          {showTouchControls && (
            <div className="flex items-end justify-between px-1 pb-1">
              {/* Virtual Joystick Left */}
              <div className="flex flex-col items-start gap-2">
                {/* Big One-Tap Draw/Battle Switch for left thumb */}
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onToggleDrawMode();
                  }}
                  className={`pointer-events-auto flex h-11 items-center gap-1.5 rounded-full border-2 px-4 text-xs font-bold ${
                    drawMode
                      ? 'border-[#F7D560] bg-[#F7D560]/30 text-[#FFF6CF]'
                      : 'border-[#F2F0E6]/70 bg-[#122A20]/85 text-[#F2F0E6]'
                  }`}
                >
                  {drawMode ? <Pencil className="h-4 w-4" /> : <Swords className="h-4 w-4" />}
                  <span>{drawMode ? '描画中' : '戦闘中'}</span>
                </button>

                <div
                  className="game-touch-lock pointer-events-auto relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#F2F0E6]/45 bg-[#122A20]/55"
                  onTouchStart={handleJoyStart}
                  onTouchMove={handleJoyMove}
                  onTouchEnd={handleJoyEnd}
                  onTouchCancel={handleJoyEnd}
                >
                  <div
                    ref={knobRef}
                    className="h-12 w-12 rounded-full border-2 border-[#F7D560] bg-[#F2F0E6]/30 transition-transform duration-75"
                  />
                </div>
              </div>

              {/* Right Action Cluster */}
              <div className="game-touch-lock pointer-events-auto grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onTouchElement(0);
                  }}
                  className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#F2F0E6]/55 bg-[#122A20]/80 text-[10px] font-bold"
                  style={{ color: el0?.color }}
                >
                  {selfPlayer && selfPlayer.elementCooldowns[0] > 0
                    ? Math.ceil(selfPlayer.elementCooldowns[0])
                    : el0?.name.slice(0, 2)}
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onTouchSkill();
                  }}
                  className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#F7D560] bg-[#1F4234]/85 text-[10px] font-bold text-[#F7D560]"
                >
                  {selfPlayer && selfPlayer.skillCooldown > 0 ? Math.ceil(selfPlayer.skillCooldown) : 'SKILL'}
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onTouchEraser();
                  }}
                  className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#F4A28C] bg-[#122A20]/85 text-[10px] font-bold text-[#F4A28C]"
                >
                  {selfPlayer && selfPlayer.eraserCooldown > 0 ? Math.ceil(selfPlayer.eraserCooldown) : <Eraser className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onTouchDash();
                  }}
                  className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#72CCF0] bg-[#122A20]/85 text-[10px] font-bold text-[#72CCF0]"
                >
                  DASH
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onTouchJump(true);
                  }}
                  onTouchEnd={() => onTouchJump(false)}
                  className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#F2F0E6] bg-[#1A382B]/85 text-[#F2F0E6]"
                >
                  <ArrowUp className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    if (drawMode) onToggleDrawMode();
                    onTouchAttack(true);
                  }}
                  onTouchEnd={() => onTouchAttack(false)}
                  className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#F7D560] bg-[#F7D560]/25 text-xs font-bold text-[#FFF6CF]"
                >
                  ATK
                </button>
              </div>
            </div>
          )}

          {/* Main Bottom Status Bar with Instant Segmented Mode Switcher */}
          {selfPlayer && (
            <div className="pointer-events-auto mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 rounded-sm border border-[#F2F0E6]/45 bg-[#11261D]/90 px-3 py-2">
              {/* HP & Chalk Bars */}
              <div className="flex min-w-[155px] flex-1 flex-col gap-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-6 font-mono text-[11px] text-[#88DE9D]">HP</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-[2px] bg-[#0A1A13]">
                    <div
                      className="h-full transition-all duration-100"
                      style={{
                        width: `${Math.max(0, (selfPlayer.hp / selfPlayer.maxHp) * 100)}%`,
                        backgroundColor: selfPlayer.hp > 50 ? '#88DE9D' : selfPlayer.hp > 25 ? '#F7D560' : '#EF6F6C',
                      }}
                    />
                  </div>
                  <span className="w-7 text-right font-mono text-[11px] tabular-nums">{Math.ceil(selfPlayer.hp)}</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-6 font-mono text-[11px] text-[#F2F0E6]/80">粉</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-[2px] bg-[#0A1A13]">
                    <div
                      className="h-full bg-[#F2F0E6] transition-all duration-100"
                      style={{ width: `${Math.max(0, (selfPlayer.chalk / selfPlayer.maxChalk) * 100)}%` }}
                    />
                  </div>
                  <span className="w-7 text-right font-mono text-[11px] tabular-nums">{Math.floor(selfPlayer.chalk)}</span>
                </div>
              </div>

              {/* Instant One-Tap Battle ↔ Draw Switcher */}
              <div
                className="flex items-center rounded-sm border-2 border-[#F2F0E6]/45 bg-[#0C1E17] p-0.5"
                title="Q / Tab キーで即切替、右クリック長押しでも即描画できます"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (drawMode) onToggleDrawMode();
                  }}
                  className={`flex h-9 cursor-pointer items-center gap-1.5 rounded-[2px] px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                    !drawMode
                      ? 'bg-[#F2F0E6] text-[#11261D]'
                      : 'text-[#F2F0E6]/70 hover:text-[#F2F0E6]'
                  }`}
                >
                  <Swords className="h-3.5 w-3.5" />
                  <span>戦闘</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!drawMode) onToggleDrawMode();
                  }}
                  className={`flex h-9 cursor-pointer items-center gap-1.5 rounded-[2px] px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                    drawMode
                      ? 'bg-[#F7D560] text-[#11261D]'
                      : 'text-[#F2F0E6]/70 hover:text-[#F7D560]'
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>描画 (Q)</span>
                </button>
              </div>

              {/* Active Weapon, Skill, Elements, Eraser */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onTouchSkill}
                  className="flex cursor-pointer items-center gap-1.5 rounded-sm border border-[#F2F0E6]/35 bg-[#19362A] px-2 py-1 text-[11px]"
                  title="Eキー: 武器スキル"
                >
                  <WeaponIcon id={selfPlayer.weapon} className="h-7 w-7 shrink-0" />
                  <div className="hidden text-left leading-tight lg:block">
                    <div className="font-semibold text-[#F7D560]">{weapon?.skillName}</div>
                    <div className="font-mono text-[10px] tabular-nums text-[#F2F0E6]/75">
                      {selfPlayer.skillCooldown > 0 ? `${selfPlayer.skillCooldown.toFixed(1)}s` : 'E: READY'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onTouchElement(0)}
                  className="flex h-10 min-w-[44px] cursor-pointer flex-col items-center justify-center rounded-sm border border-[#F2F0E6]/35 bg-[#142D23] px-1 text-[10px]"
                  title="1キー: 属性1"
                >
                  <span className="font-semibold" style={{ color: el0?.color }}>
                    {el0?.name.slice(0, 2)}
                  </span>
                  <span className="font-mono tabular-nums text-[#F2F0E6]/70">
                    {selfPlayer.elementCooldowns[0] > 0 ? `${Math.ceil(selfPlayer.elementCooldowns[0])}s` : '1'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onTouchElement(1)}
                  className="flex h-10 min-w-[44px] cursor-pointer flex-col items-center justify-center rounded-sm border border-[#F2F0E6]/35 bg-[#142D23] px-1 text-[10px]"
                  title="2キー: 属性2"
                >
                  <span className="font-semibold" style={{ color: el1?.color }}>
                    {el1?.name.slice(0, 2)}
                  </span>
                  <span className="font-mono tabular-nums text-[#F2F0E6]/70">
                    {selfPlayer.elementCooldowns[1] > 0 ? `${Math.ceil(selfPlayer.elementCooldowns[1])}s` : '2'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onTouchEraser}
                  className="flex h-10 min-w-[44px] cursor-pointer flex-col items-center justify-center rounded-sm border border-[#F4A28C]/65 bg-[#1F352B] px-1 text-[10px]"
                  title="Fキー: 黒板消し"
                >
                  <Eraser className="h-3.5 w-3.5 text-[#F4A28C]" />
                  <span className="font-mono tabular-nums text-[#F2F0E6]/80">
                    {selfPlayer.eraserCooldown > 0 ? `${selfPlayer.eraserCooldown.toFixed(0)}s` : 'F'}
                  </span>
                </button>
              </div>

              {/* 5 Draw Types (clicking also jumps straight into Draw Mode!) */}
              <div className="flex items-center gap-1">
                {DRAW_TYPES.map((dt) => {
                  const info = DRAWING_TYPE_INFO[dt.id];
                  const active = drawType === dt.id;
                  return (
                    <button
                      key={dt.id}
                      type="button"
                      onClick={() => {
                        onSelectDrawType(dt.id);
                        if (!drawMode) onToggleDrawMode();
                      }}
                      title={`${dt.key}: ${info.label} — ${info.desc}`}
                      className={`flex h-10 min-w-[36px] cursor-pointer flex-col items-center justify-center rounded-sm border px-1 text-[10px] ${
                        active && drawMode
                          ? 'border-[#F7D560] bg-[#1F4234]'
                          : active
                          ? 'border-[#F2F0E6]/70 bg-[#19362A]'
                          : 'border-[#F2F0E6]/20 bg-[#122A20]'
                      }`}
                    >
                      <span className="font-semibold" style={{ color: info.color }}>
                        {info.short}
                      </span>
                      <span className="font-mono text-[9px] text-[#F2F0E6]/55">{dt.key}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
