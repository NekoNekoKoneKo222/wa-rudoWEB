import { Bug, Gamepad2, LogOut, Settings, Shield } from 'lucide-react';
import {
  GameModeId,
  HudSnapshot,
  INK_TYPES,
  PlayerState,
  TEAM_COLORS,
  TouchControlConfig,
  WEAPONS,
} from '../shared/types';

interface GameHUDProps {
  hud: HudSnapshot;
  stickMode: TouchControlConfig['enabled'];
  onToggleStick: () => void;
  onOpenSettings: () => void;
  onToggleDebug: () => void;
  onLeave: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function GameHUD({
  hud,
  stickMode,
  onToggleStick,
  onOpenSettings,
  onToggleDebug,
  onLeave,
}: GameHUDProps) {
  const me = hud.localPlayer;
  const wp = me ? WEAPONS[me.weapon] : WEAPONS[0];
  const inkCfg = me ? INK_TYPES[me.inkType] : INK_TYPES[0];
  const totalPainted = Math.max(0.1, hud.orangeTurf + hud.blueTurf);
  const orangeBarPct = Math.round((hud.orangeTurf / totalPainted) * 100);
  const connQuality = hud.ping <= 40 ? 'GOOD' : hud.ping <= 100 ? 'FAIR' : 'HIGH';
  const stickLabel = stickMode === 'ON' ? 'STICK ON' : stickMode === 'OFF' ? 'STICK OFF' : 'STICK';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none safe-area-inset flex flex-col justify-between p-2.5 md:p-4">
      {/* Top Bar: Clean Scoreboard + Instant Controls */}
      <div className="flex items-start justify-between gap-2">
        {/* Left: Compact Perf Readout */}
        <div className="bg-[#0F1419]/84 border border-white/15 rounded-lg px-2.5 py-1.5 text-[11px] font-mono-tabular text-slate-200 flex items-center gap-2 pointer-events-auto">
          <span>{hud.fps} FPS</span>
          {hud.isOnline && (
            <>
              <span className="text-slate-600">·</span>
              <span className={hud.ping > 100 ? 'text-rose-400' : hud.ping > 45 ? 'text-amber-300' : 'text-emerald-400'}>
                {hud.ping}ms {connQuality}
              </span>
            </>
          )}
        </div>

        {/* Center: Crisp Score & Timer */}
        <div className="bg-[#0F1419]/90 border border-white/18 rounded-xl px-4 md:px-6 py-1.5 min-w-[215px] md:min-w-[340px]">
          <div className="flex items-center justify-between gap-3 font-mono-tabular">
            <div className="text-sm md:text-base font-extrabold text-[#FF8566]">
              {hud.mode === GameModeId.INK_DOMINATION
                ? `${hud.orangeDomPoints} PT`
                : hud.mode === GameModeId.RAGDOLL_MAYHEM || hud.mode === GameModeId.COMBO_ARENA
                  ? `${hud.orangeKos} KO`
                  : `${hud.orangeTurf.toFixed(1)}%`}
            </div>

            <div className="font-display font-extrabold text-2xl md:text-3xl text-white tracking-wider leading-none">
              {formatClock(hud.timeLeft)}
            </div>

            <div className="text-sm md:text-base font-extrabold text-[#4DA3FF]">
              {hud.mode === GameModeId.INK_DOMINATION
                ? `${hud.blueDomPoints} PT`
                : hud.mode === GameModeId.RAGDOLL_MAYHEM || hud.mode === GameModeId.COMBO_ARENA
                  ? `${hud.blueKos} KO`
                  : `${hud.blueTurf.toFixed(1)}%`}
            </div>
          </div>

          <div className="mt-1.5 h-2.5 bg-slate-800 rounded-sm overflow-hidden flex">
            <div
              className="h-full bg-[#FF4D2A] transition-[width] duration-150"
              style={{ width: `${hud.orangeTurf + hud.blueTurf > 0 ? orangeBarPct : 50}%` }}
            />
            <div className="h-full bg-[#0066FF] flex-1" />
          </div>
        </div>

        {/* Right: 1-Tap Stick Toggle + Quick Utility Buttons */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            onClick={onToggleStick}
            className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-[11px] font-mono-tabular font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              stickMode === 'ON'
                ? 'bg-[#0066FF] border-[#4DA3FF] text-white'
                : 'bg-[#0F1419]/84 border-white/15 text-slate-200 hover:bg-[#1E2733]'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{stickLabel}</span>
          </button>
          <button
            onClick={onToggleDebug}
            aria-label="Debug"
            className="p-2 bg-[#0F1419]/84 hover:bg-[#1E2733] border border-white/15 rounded-lg text-slate-200 cursor-pointer"
          >
            <Bug className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenSettings}
            aria-label="Settings"
            className="p-2 bg-[#0F1419]/84 hover:bg-[#1E2733] border border-white/15 rounded-lg text-slate-200 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={onLeave}
            aria-label="Leave"
            className="p-2 bg-[#0F1419]/84 hover:bg-rose-900/75 border border-white/15 rounded-lg text-slate-200 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center Countdown / KO / Reconnect Banner */}
      {hud.countdown > 0 && (
        <div className="self-center font-display font-extrabold text-7xl md:text-9xl text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.65)]">
          {Math.ceil(hud.countdown)}
        </div>
      )}
      {hud.connectionStatus === 'RECONNECTING' && (
        <div className="self-center px-5 py-2.5 bg-amber-600/95 rounded-lg font-bold text-sm text-white">
          再接続中...（30秒以内ならそのまま復帰可能）
        </div>
      )}
      {me && me.state === PlayerState.KO && (
        <div className="self-center text-center">
          <div className="font-display font-extrabold text-5xl text-rose-400 drop-shadow-lg">KO</div>
          <div className="font-mono-tabular text-sm text-white">リスポーン {me.respawnTimer.toFixed(1)}s</div>
        </div>
      )}

      {/* Combo Counter Callout (Top-Right Below Header) */}
      {me && me.comboCount >= 2 && (
        <div className="fixed right-4 top-20 text-right">
          <div className="font-display font-extrabold text-4xl md:text-5xl text-[#FEF08A] leading-none drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)]">
            {me.comboCount} HIT
          </div>
          <div className="font-display font-bold text-lg text-[#FF8566] tracking-wider">
            {me.comboName || 'INK COMBO'}
          </div>
          <div className="font-mono-tabular text-[11px] text-white/90">
            {me.comboDamage} DMG · x{me.comboMult.toFixed(2)} · +{me.comboInkGain} INK
          </div>
        </div>
      )}

      {/* v1.1 Special Physics Combo Banner */}
      {me && me.specialComboTimer > 0 && me.specialComboLabel && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 text-center pointer-events-none">
          <div className="font-display font-extrabold text-2xl md:text-4xl text-[#FEF08A] tracking-wider drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)] whitespace-nowrap">
            {me.specialComboLabel}
          </div>
        </div>
      )}

      {/* Bottom Compact Status Dock — centered cleanly away from Twin-Stick thumb corners! */}
      {me && (
        <div className="flex flex-col items-center gap-1.5">
          {(me.ropeActive || me.surfing || me.grabbingEnemy || me.grabbedByEnemy) && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-mono-tabular font-bold">
              {me.ropeActive && (
                <span className="px-2.5 py-0.5 rounded bg-[#0284C7]/90 border border-[#7DD3FC]/50 text-white">
                  ROPE {me.ropeLenMeters.toFixed(1)}m · [W/S]巻取 [SPACE]跳
                </span>
              )}
              {me.surfing && (
                <span className="px-2.5 py-0.5 rounded bg-[#059669]/90 border border-[#6EE7B7]/50 text-white">
                  SURFING
                </span>
              )}
              {me.grabbingEnemy && (
                <span className="px-2.5 py-0.5 rounded bg-[#EA580C]/92 border border-[#FEF08A]/70 text-white">
                  HOLDING · [LMB]投 [RMB]叩付
                </span>
              )}
              {me.grabbedByEnemy && (
                <span className="px-2.5 py-0.5 rounded bg-rose-600/95 border border-white/50 text-white">
                  GRABBED! [R]脱出
                </span>
              )}
            </div>
          )}

          <div className="flex items-end justify-center gap-3">
            <div className="bg-[#0F1419]/88 border border-white/15 rounded-xl px-3.5 py-2 w-[260px] md:w-[320px]">
              <div className="flex items-center justify-between text-xs font-mono-tabular mb-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-white">HP {me.hp}/{me.maxHp}</span>
                  {me.invulnTimer > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#38BDF8]">
                      <Shield className="w-3 h-3" />
                      保護 {me.invulnTimer.toFixed(1)}s
                    </span>
                  )}
                </div>
                <span className="text-slate-300">
                  {me.state === PlayerState.RAGDOLL ? 'RAGDOLL [受身]' : me.state === PlayerState.STAGGER ? 'STAGGER' : `KO ${me.kos}`}
                </span>
              </div>
              <div className="h-2.5 bg-slate-800 rounded-sm overflow-hidden mb-1.5">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{ width: `${(me.hp / me.maxHp) * 100}%`, backgroundColor: me.hp < 30 ? '#F43F5E' : '#10B981' }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono-tabular mb-1">
                <span className="font-bold" style={{ color: TEAM_COLORS[me.team].bright }}>INK {me.ink}%</span>
                <span className="text-slate-400 truncate max-w-[180px]">{wp.nameJa} · {inkCfg.nameJa}</span>
              </div>
              <div className="h-2 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{ width: `${(me.ink / me.maxInk) * 100}%`, backgroundColor: TEAM_COLORS[me.team].main }}
                />
              </div>
            </div>

            {/* Desktop Cooldown Bar */}
            <div className="hidden lg:flex items-center gap-1.5 bg-[#0F1419]/88 border border-white/15 rounded-xl px-2.5 py-2 text-[10px] font-mono-tabular">
              {[
                { key: 'E', label: '強攻撃', cd: me.heavyCdRatio },
                { key: 'Q', label: '特殊技', cd: me.specialCdRatio },
                { key: 'SHIFT', label: 'ダッシュ', cd: me.dashCdRatio },
                { key: 'G', label: 'ロープ', cd: 0 },
                { key: 'T', label: '掴み', cd: me.grabCdRatio },
                { key: 'C', label: 'サーフ', cd: 0 },
                { key: 'R', label: '受身', cd: 0 },
              ].map(item => (
                <div key={item.key} className="relative px-2 py-1.5 bg-[#1B222C] rounded border border-white/10 text-center overflow-hidden min-w-[46px]">
                  {item.cd > 0 && (
                    <div className="absolute inset-x-0 bottom-0 bg-black/75" style={{ height: `${item.cd * 100}%` }} />
                  )}
                  <div className="relative font-bold text-white">{item.key}</div>
                  <div className="relative text-slate-400">{item.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
