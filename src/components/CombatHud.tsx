import { useGameStore } from '../store/gameStore';
import { CONSTANTS } from '../game/shared/types';
import { WEAPONS } from '../game/shared/weapons';
import { LogOut, Volume2, VolumeX } from 'lucide-react';
import { gameAudio } from '../game/client/audio';

interface CombatHudProps {
  onExit: () => void;
  onSelectSlot: (slot: 0 | 1) => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function CombatHud({ onExit, onSelectSlot }: CombatHudProps) {
  const hud = useGameStore((s) => s.hud);
  const mode = useGameStore((s) => s.mode);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);

  const is3D = hud.dimMode === '3D';
  const dimAccent = is3D ? '#a855f7' : '#38bdf8';
  const dimBorder = is3D ? 'border-purple-400/55' : 'border-sky-400/45';
  const dimBg = is3D ? 'bg-purple-950/72' : 'bg-slate-950/72';

  const activeSlotObj = hud.slots[hud.activeSlot];
  const activeDef = activeSlotObj ? WEAPONS[activeSlotObj.weaponId] : null;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));

  const dimPct = is3D
    ? (hud.dimTimer / CONSTANTS.SHIFT_DURATION) * 100
    : hud.dimCooldown > 0
    ? ((CONSTANTS.SHIFT_COOLDOWN - hud.dimCooldown) / CONSTANTS.SHIFT_COOLDOWN) * 100
    : 100;

  return (
    <div className="fixed inset-0 pointer-events-none z-10 overflow-hidden select-none">
      {/* Subtle dimensional edge tint (no backdrop-blur for max FPS!) */}
      <div
        className="fixed inset-0 pointer-events-none transition-opacity duration-300"
        style={{
          boxShadow: is3D
            ? 'inset 0 0 90px rgba(168, 85, 247, 0.36)'
            : 'inset 0 0 55px rgba(56, 189, 248, 0.14)',
        }}
      />

      {/* World-projected enemy overhead labels */}
      {hud.labels.map((lb) => (
        <div
          key={lb.id}
          className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center pointer-events-none"
          style={{ left: lb.x, top: lb.y }}
        >
          <span className="text-[11px] font-display font-semibold tracking-wider text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] whitespace-nowrap">
            {lb.name} {lb.dimMode === '3D' ? '· 3D' : ''} {lb.unarmed ? '· 素手' : ''}
          </span>
          <div className="w-12 h-1.5 bg-slate-950/85 border border-white/20 overflow-hidden mt-0.5">
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${Math.max(0, Math.min(100, (lb.hp / lb.maxHp) * 100))}%`,
                backgroundColor: lb.color,
              }}
            />
          </div>
          {lb.canSteal && (
            <span className="mt-1 px-1.5 py-0.5 bg-amber-400 text-slate-950 font-display text-[10px] font-bold tracking-wider">
              E: 奪う
            </span>
          )}
        </div>
      ))}

      {/* Top Row: Score / Timer / Minimap + Kill Log */}
      <div className="fixed top-3 left-3 right-3 flex items-start justify-between gap-3">
        {/* Top-Left: Compact KO Stats & Exit */}
        <div className={`pointer-events-auto flex items-center gap-3 px-3.5 py-2 border ${dimBorder} ${dimBg}`}>
          <div className="flex items-baseline gap-2 font-mono-tab text-sm">
            <span className="text-slate-400 text-xs">KO</span>
            <span className="font-bold text-white text-lg leading-none">{hud.ko}</span>
            <span className="text-slate-600">/</span>
            <span className="text-slate-400 text-xs">D</span>
            <span className="font-semibold text-slate-300">{hud.deaths}</span>
            <span className="text-slate-600">·</span>
            <span className="text-amber-300 text-xs">奪</span>
            <span className="font-semibold text-amber-200">{hud.steals}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              gameAudio.muted = !settings.muted;
              updateSettings({ muted: !settings.muted });
            }}
            aria-label="Toggle sound"
            className="p-1.5 text-slate-300 hover:text-white transition-colors"
          >
            {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onExit}
            aria-label="Leave match"
            className="flex items-center gap-1 px-2 py-1 text-xs font-display font-semibold text-slate-200 hover:text-white border border-white/15 hover:border-white/40 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>退出</span>
          </button>
        </div>

        {/* Top-Center: Match Clock & Dimension Plane Label */}
        <div className={`flex items-center gap-3 px-5 py-2 border ${dimBorder} ${dimBg}`}>
          <span
            className="font-display text-xs font-bold tracking-[0.18em]"
            style={{ color: dimAccent }}
          >
            {is3D ? '3D SHIFT' : '2D PLANE'}
          </span>
          <span className="text-slate-600">|</span>
          <span className="font-mono-tab font-bold text-xl text-white leading-none">
            {mode === 'training' ? 'TRAIN' : formatClock(hud.timeRemaining)}
          </span>
        </div>

        {/* Top-Right: Minimap (X/Z depth plane!) + Kill Log */}
        <div className="flex flex-col items-end gap-2">
          <div className={`p-1.5 border ${dimBorder} ${dimBg}`}>
            <div className="relative w-36 h-14 bg-slate-900/90 border border-white/10 overflow-hidden">
              {/* Z=0 safe 2D lane line */}
              <div className="absolute left-0 right-0 top-1/2 h-px bg-sky-400/55" />
              {hud.minimap.map((m) => {
                if (!m.alive) return null;
                const px = ((m.x + CONSTANTS.WORLD_HALF_X) / (CONSTANTS.WORLD_HALF_X * 2)) * 100;
                const pz = ((m.z + CONSTANTS.WORLD_HALF_Z) / (CONSTANTS.WORLD_HALF_Z * 2)) * 100;
                return (
                  <div
                    key={m.id}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{
                      left: `${px}%`,
                      top: `${pz}%`,
                      width: m.isLocal ? 9 : 6,
                      height: m.isLocal ? 9 : 6,
                      backgroundColor: m.color,
                      border: m.isLocal ? '2px solid #fff' : 'none',
                    }}
                  />
                );
              })}
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 font-mono-tab mt-0.5 px-0.5">
              <span>Z-奥</span>
              <span>{hud.playerCount}人</span>
              <span>Z+前</span>
            </div>
          </div>

          {hud.killLog.length > 0 && (
            <div className="flex flex-col items-end gap-1 max-w-[260px]">
              {hud.killLog.slice(-3).map((kl) => (
                <div
                  key={kl.id}
                  className="px-2.5 py-1 bg-slate-950/75 border border-white/10 text-[11px] font-display flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span style={{ color: kl.killerColor }} className="font-bold">
                    {kl.killerName}
                  </span>
                  <span className="text-slate-400 text-[10px]">[{kl.weaponName}]</span>
                  <span style={{ color: kl.victimColor }} className="font-bold">
                    {kl.victimName}
                  </span>
                  {kl.tag && <span className="text-amber-300 text-[10px] font-bold">{kl.tag}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Center Action Popups & Prompts */}
      <div className="fixed inset-x-0 top-24 flex flex-col items-center gap-1.5 pointer-events-none">
        {hud.banners.map((b) => (
          <div
            key={b.id}
            className="px-4 py-1 bg-slate-950/82 border border-white/20 font-display text-sm font-bold tracking-[0.16em]"
            style={{ color: b.color }}
          >
            {b.text}
          </div>
        ))}
        {hud.backsideBuff && (
          <div className="px-3 py-0.5 bg-fuchsia-950/85 border border-fuchsia-400/60 font-display text-xs font-bold tracking-wider text-fuchsia-200">
            BACKSIDE 準備完了 (1.5x DMG)
          </div>
        )}
        {hud.paperFlatten && (
          <div className="px-3 py-0.5 bg-purple-950/85 border border-purple-300/60 font-display text-xs font-bold tracking-wider text-purple-200">
            PAPER FLATTEN (極薄状態)
          </div>
        )}
      </div>

      {/* Hit Marker Center Crosshair Flash */}
      {hud.hitMarkerAlpha > 0.05 && (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{ opacity: hud.hitMarkerAlpha }}
        >
          <div className="w-8 h-8 relative">
            <div className="absolute left-0 top-1/2 w-2.5 h-0.5 bg-amber-300 -translate-y-1/2 rotate-45" />
            <div className="absolute right-0 top-1/2 w-2.5 h-0.5 bg-amber-300 -translate-y-1/2 -rotate-45" />
            <div className="absolute top-0 left-1/2 w-0.5 h-2.5 bg-amber-300 -translate-x-1/2 rotate-45" />
            <div className="absolute bottom-0 left-1/2 w-0.5 h-2.5 bg-amber-300 -translate-x-1/2 -rotate-45" />
          </div>
        </div>
      )}

      {/* Compact iPad Status Strip (keeps bottom corners clear for virtual joysticks!) */}
      {settings.showTouchControls && (
        <div className="pointer-events-auto fixed top-16 left-3 right-3 flex items-center justify-between gap-2">
          <div className={`flex items-center gap-3 px-3 py-1.5 border ${dimBorder} ${dimBg} min-w-[200px]`}>
            <div className="flex-1">
              <div className="flex justify-between text-[10px] font-mono-tab text-white leading-none mb-0.5">
                <span>HP</span>
                <span>{hud.hp}/{hud.maxHp}</span>
              </div>
              <div className="w-full h-2 bg-slate-900 border border-white/15 overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${hpPct}%`,
                    backgroundColor: hpPct > 45 ? '#22c55e' : hpPct > 25 ? '#eab308' : '#ef4444',
                  }}
                />
              </div>
            </div>
            <div className="w-20">
              <div className="flex justify-between text-[10px] font-mono-tab leading-none mb-0.5" style={{ color: dimAccent }}>
                <span>{is3D ? '3D' : '2D'}</span>
                <span>{is3D ? `${hud.dimTimer.toFixed(1)}s` : hud.dimCooldown > 0 ? `${hud.dimCooldown.toFixed(1)}s` : 'OK'}</span>
              </div>
              <div className="w-full h-2 bg-slate-900 border border-white/15 overflow-hidden">
                <div className="h-full" style={{ width: `${dimPct}%`, backgroundColor: dimAccent }} />
              </div>
            </div>
          </div>

          <div className={`flex items-center gap-1.5 px-2.5 py-1 border ${dimBorder} ${dimBg}`}>
            {([0, 1] as const).map((idx) => {
              const s = hud.slots[idx];
              const isAct = hud.activeSlot === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectSlot(idx)}
                  className={`px-2.5 py-1.5 text-[11px] font-display border whitespace-nowrap ${
                    isAct
                      ? 'border-white/80 bg-white/18 text-white font-bold'
                      : 'border-white/15 bg-slate-900/65 text-slate-400'
                  }`}
                >
                  {s ? `${WEAPONS[s.weaponId].name} ${s.reloading ? 'R…' : `${s.ammo}/${s.maxAmmo}`}` : '素手'}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Interact Prompt */}
      {(hud.stealPrompt || hud.pickupPrompt) && !settings.showTouchControls && (
        <div className="fixed left-1/2 bottom-28 -translate-x-1/2 px-4 py-1.5 bg-slate-950/85 border border-amber-400/70 font-display text-xs font-bold tracking-wider text-amber-300">
          {hud.stealPrompt ?? hud.pickupPrompt}
        </div>
      )}

      {/* Bottom-Left: HP & Dimension Shift Gauge */}
      {!settings.showTouchControls && (
        <div className={`fixed bottom-4 left-4 w-72 p-3 border ${dimBorder} ${dimBg}`}>
          <div className="flex items-baseline justify-between mb-1">
            <span className="font-display text-xs font-semibold tracking-wider text-slate-300">HP</span>
            <span className="font-mono-tab font-bold text-lg text-white leading-none">
              {hud.hp}
              <span className="text-xs text-slate-400"> / {hud.maxHp}</span>
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-900 border border-white/15 overflow-hidden mb-3">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${hpPct}%`,
                backgroundColor: hpPct > 45 ? '#22c55e' : hpPct > 25 ? '#eab308' : '#ef4444',
              }}
            />
          </div>

          <div className="flex items-baseline justify-between mb-1">
            <span className="font-display text-xs font-bold tracking-wider" style={{ color: dimAccent }}>
              DIMENSION SHIFT [SHIFT]
            </span>
            <span className="font-mono-tab text-xs font-semibold text-white">
              {is3D
                ? `${hud.dimTimer.toFixed(1)}s`
                : hud.dimCooldown > 0
                ? `CD ${hud.dimCooldown.toFixed(1)}s`
                : 'READY'}
            </span>
          </div>
          <div className="w-full h-2 bg-slate-900 border border-white/15 overflow-hidden">
            <div
              className="h-full transition-all duration-75"
              style={{ width: `${dimPct}%`, backgroundColor: dimAccent }}
            />
          </div>
        </div>
      )}

      {/* Bottom-Center: Compact Key Hints (desktop only) */}
      {!settings.showTouchControls && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 bg-slate-950/68 border border-white/12 text-[11px] font-display text-slate-300 flex items-center gap-3 whitespace-nowrap">
          <span>A/D 移動</span>
          <span>W ジャンプ</span>
          <span>S しゃがみ</span>
          <span>Space ダッシュ</span>
          <span style={{ color: dimAccent }}>Shift 次元切替</span>
          <span>E 奪う/拾う</span>
          <span>F 投げる</span>
          <span>R リロード</span>
          <span>V/右クリック パリィ</span>
          {is3D && <span className="text-fuchsia-300">Q/C 極薄</span>}
        </div>
      )}

      {/* Bottom-Right: Weapon Slots & Ammo */}
      {!settings.showTouchControls && (
        <div className={`pointer-events-auto fixed bottom-4 right-4 w-68 p-3 border ${dimBorder} ${dimBg}`}>
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <span
              className="font-display text-base font-bold tracking-wider truncate"
              style={{ color: activeDef ? activeDef.color : '#e2e8f0' }}
            >
              {activeDef ? activeDef.name : 'UNARMED (素手)'}
            </span>
            <span className="font-mono-tab font-bold text-xl text-white leading-none">
              {activeSlotObj ? (
                activeSlotObj.reloading ? (
                  <span className="text-xs text-amber-300">RELOAD</span>
                ) : (
                  <>
                    {activeSlotObj.ammo}
                    <span className="text-xs text-slate-400">/{activeSlotObj.maxAmmo}</span>
                  </>
                )
              ) : (
                <span className="text-xs text-slate-400">MELEE</span>
              )}
            </span>
          </div>

          {activeSlotObj?.reloading && (
            <div className="w-full h-1.5 bg-slate-900 overflow-hidden mb-2">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${Math.round(activeSlotObj.reloadRatio * 100)}%` }}
              />
            </div>
          )}

          {hud.chargeRatio > 0.05 && (
            <div className="w-full h-1.5 bg-slate-900 overflow-hidden mb-2">
              <div
                className="h-full bg-cyan-300"
                style={{ width: `${Math.round(hud.chargeRatio * 100)}%` }}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5 mt-2">
            {([0, 1] as const).map((idx) => {
              const s = hud.slots[idx];
              const isAct = hud.activeSlot === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectSlot(idx)}
                  className={`px-2 py-1 text-left border text-[11px] font-display transition-colors truncate ${
                    isAct
                      ? 'border-white/75 bg-white/15 text-white font-bold'
                      : 'border-white/15 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {idx + 1}: {s ? WEAPONS[s.weaponId].name : 'EMPTY'}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Respawn overlay */}
      {!hud.alive && (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-950/55 pointer-events-none">
          <div className="px-8 py-5 border border-rose-400/60 bg-slate-950/90 text-center">
            <div className="font-display text-3xl font-bold tracking-[0.2em] text-rose-400">KO</div>
            <div className="font-mono-tab text-sm text-slate-200 mt-1">
              リスポーンまで {hud.respawnTimer.toFixed(1)}s
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
