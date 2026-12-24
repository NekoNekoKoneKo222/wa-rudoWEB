import { Bug, LogOut, Settings } from 'lucide-react';
import {
  GameModeId,
  HudSnapshot,
  INK_TYPES,
  PlayerState,
  Team,
  TEAM_COLORS,
  WEAPONS,
} from '../shared/types';

interface GameHUDProps {
  hud: HudSnapshot;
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

export function GameHUD({ hud, onOpenSettings, onToggleDebug, onLeave }: GameHUDProps) {
  const me = hud.localPlayer;
  const wp = me ? WEAPONS[me.weapon] : WEAPONS[0];
  const inkCfg = me ? INK_TYPES[me.inkType] : INK_TYPES[0];
  const totalPainted = Math.max(0.1, hud.orangeTurf + hud.blueTurf);
  const orangeBarPct = Math.round((hud.orangeTurf / totalPainted) * 100);
  const connQuality = hud.ping <= 40 ? 'GOOD' : hud.ping <= 100 ? 'FAIR' : 'HIGH';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none safe-area-inset flex flex-col justify-between p-2.5 md:p-4">
      {/* Top Bar: Turf / Score / Timer / Utility */}
      <div className="flex items-start justify-between gap-2">
        {/* Left: Compact Perf Readout */}
        <div className="bg-[#0F1419]/82 border border-white/12 rounded-lg px-2.5 py-1.5 text-[11px] font-mono-tabular text-slate-300 flex items-center gap-2 pointer-events-auto">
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

        {/* Center Score & Timer */}
        <div className="bg-[#0F1419]/88 border border-white/15 rounded-xl px-3 md:px-5 py-1.5 min-w-[210px] md:min-w-[320px]">
          <div className="flex items-center justify-between gap-3 font-mono-tabular">
            <div className="text-left">
              <div className="text-xs md:text-sm font-bold text-[#FF8566]">
                {hud.mode === GameModeId.INK_DOMINATION
                  ? `${hud.orangeDomPoints} PT`
                  : hud.mode === GameModeId.RAGDOLL_MAYHEM || hud.mode === GameModeId.COMBO_ARENA
                    ? `${hud.orangeKos} KO`
                    : `${hud.orangeTurf.toFixed(1)}%`}
              </div>
            </div>

            <div className="font-display font-extrabold text-xl md:text-2xl text-white tracking-wider">
              {formatClock(hud.timeLeft)}
            </div>

            <div className="text-right">
              <div className="text-xs md:text-sm font-bold text-[#4DA3FF]">
                {hud.mode === GameModeId.INK_DOMINATION
                  ? `${hud.blueDomPoints} PT`
                  : hud.mode === GameModeId.RAGDOLL_MAYHEM || hud.mode === GameModeId.COMBO_ARENA
                    ? `${hud.blueKos} KO`
                    : `${hud.blueTurf.toFixed(1)}%`}
              </div>
            </div>
          </div>

          {/* Live Turf / Domination ratio bar */}
          <div className="mt-1 h-2 bg-slate-800 rounded-sm overflow-hidden flex">
            <div className="h-full bg-[#FF4D2A] transition-[width] duration-150" style={{ width: `${hud.orangeTurf + hud.blueTurf > 0 ? orangeBarPct : 50}%` }} />
            <div className="h-full bg-[#0066FF] flex-1" />
          </div>
        </div>

        {/* Right: Quick Controls */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            onClick={onToggleDebug}
            aria-label="Debug"
            className="p-2 bg-[#0F1419]/82 hover:bg-[#1E2733] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
          >
            <Bug className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenSettings}
            aria-label="Settings"
            className="p-2 bg-[#0F1419]/82 hover:bg-[#1E2733] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={onLeave}
            aria-label="Leave"
            className="p-2 bg-[#0F1419]/82 hover:bg-rose-900/70 border border-white/12 rounded-lg text-slate-200 cursor-pointer"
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

      {/* Bottom Compact Local Player HUD */}
      {me && (
        <div className="flex items-end justify-between gap-3">
          <div className="bg-[#0F1419]/85 border border-white/15 rounded-xl p-2.5 md:p-3 w-[230px] md:w-[270px]">
            <div className="flex items-center justify-between text-xs font-mono-tabular mb-1">
              <span className="font-bold text-white">HP {me.hp}/{me.maxHp}</span>
              <span className="text-slate-400">
                {me.state === PlayerState.RAGDOLL ? 'RAGDOLL [R:受け身]' : me.state === PlayerState.STAGGER ? 'STAGGER' : `KO ${me.kos}`}
              </span>
            </div>
            <div className="h-2.5 bg-slate-800 rounded-sm overflow-hidden mb-2">
              <div
                className="h-full transition-[width] duration-75"
                style={{ width: `${(me.hp / me.maxHp) * 100}%`, backgroundColor: me.hp < 30 ? '#F43F5E' : '#10B981' }}
              />
            </div>

            <div className="flex items-center justify-between text-xs font-mono-tabular mb-1">
              <span style={{ color: TEAM_COLORS[me.team].bright }}>INK {me.ink}%</span>
              <span className="text-slate-400">{wp.nameJa} · {inkCfg.nameJa}</span>
            </div>
            <div className="h-2 bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full transition-[width] duration-75"
                style={{ width: `${(me.ink / me.maxInk) * 100}%`, backgroundColor: TEAM_COLORS[me.team].main }}
              />
            </div>
          </div>

          {/* Right: Desktop Cooldown Indicators (hidden on narrow touch screens so virtual buttons stay unobstructed) */}
          <div className="hidden md:flex items-center gap-2 bg-[#0F1419]/85 border border-white/15 rounded-xl px-3 py-2 text-[11px] font-mono-tabular">
            {[
              { key: 'E', label: '強攻撃', cd: me.heavyCdRatio },
              { key: 'Q', label: '特殊技', cd: me.specialCdRatio },
              { key: 'SHIFT', label: 'ダッシュ', cd: me.dashCdRatio },
              { key: 'R', label: '受け身', cd: 0 },
            ].map(item => (
              <div key={item.key} className="relative px-2.5 py-1.5 bg-[#1B222C] rounded border border-white/10 text-center overflow-hidden min-w-[54px]">
                {item.cd > 0 && (
                  <div className="absolute inset-x-0 bottom-0 bg-black/70" style={{ height: `${item.cd * 100}%` }} />
                )}
                <div className="relative font-bold text-white">{item.key}</div>
                <div className="relative text-[10px] text-slate-400">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
