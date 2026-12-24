import { useState } from 'react';
import { ArrowLeft, Play, Plus, RefreshCw, Users } from 'lucide-react';
import {
  Difficulty,
  GAME_MODES,
  HudSnapshot,
  INK_TYPES,
  InkType,
  RoomConfig,
  Team,
  TEAM_COLORS,
  WeaponId,
  WEAPONS,
} from '../shared/types';
import { MAP_LIST } from '../shared/maps';

interface PreMatchLobbyProps {
  hud: HudSnapshot;
  playerName: string;
  localTeam: Team;
  localWeapon: WeaponId;
  localInk: InkType;
  config: RoomConfig;
  onNameChange: (name: string) => void;
  onLoadoutChange: (team: Team, weapon: WeaponId, ink: InkType) => void;
  onConfigChange: (partial: Partial<RoomConfig>) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onQuickMatch: () => void;
  onReadyToggle: (ready: boolean) => void;
  onStart: () => void;
  onBack: () => void;
}

const INK_LIST = Object.values(INK_TYPES);
const DIFF_LIST: Difficulty[] = [Difficulty.EASY, Difficulty.NORMAL, Difficulty.HARD, Difficulty.EXPERT];

export function PreMatchLobby({
  hud,
  playerName,
  localTeam,
  localWeapon,
  localInk,
  config,
  onNameChange,
  onLoadoutChange,
  onConfigChange,
  onCreateRoom,
  onJoinRoom,
  onQuickMatch,
  onReadyToggle,
  onStart,
  onBack,
}: PreMatchLobbyProps) {
  const [joinCode, setJoinCode] = useState('');
  const [isReady, setIsReady] = useState(false);

  const toggleReady = () => {
    const next = !isReady;
    setIsReady(next);
    onReadyToggle(next);
  };

  return (
    <div className="fixed inset-0 z-30 bg-[#11151A] ipad-scroll safe-area-inset">
      <div className="max-w-6xl mx-auto px-4 py-5 md:px-8 md:py-8 pb-20">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#1B222C] hover:bg-[#27313F] border border-white/15 rounded-lg text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              TITLE
            </button>
            <div>
              <h2 className="font-display font-bold text-2xl md:text-3xl text-white tracking-wide">
                {hud.isOnline ? 'ONLINE MATCH' : 'LOCAL / CPU MATCH'}
              </h2>
              <div className="text-xs font-mono-tabular text-slate-400">
                {hud.isOnline
                  ? `接続: ${hud.connectionStatus}${hud.roomCode ? ` · ROOM ${hud.roomCode}` : ''}${hud.ping ? ` · ${hud.ping}ms` : ''}`
                  : 'オフライン即時対戦 · CPU AI 4段階'}
              </div>
            </div>
          </div>

          <button
            onClick={onStart}
            disabled={hud.isOnline && !hud.roomCode}
            className="flex items-center gap-2 px-7 py-3 bg-[#FF4D2A] hover:bg-[#FF6142] disabled:bg-slate-700 disabled:text-slate-400 text-white font-display font-bold text-xl tracking-wider rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            START MATCH
          </button>
        </div>

        {/* Online Room Bar */}
        {hud.isOnline && (
          <div className="mt-5 p-4 bg-[#171C23] border border-white/10 rounded-xl flex flex-wrap items-center gap-3">
            <button
              onClick={onQuickMatch}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#0066FF] hover:bg-[#1E78FF] text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              クイックマッチ
            </button>
            <button
              onClick={onCreateRoom}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#232B36] hover:bg-[#2F3947] border border-white/15 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              ルーム作成
            </button>
            <div className="flex items-center gap-2">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 4))}
                placeholder="CODE"
                className="w-24 px-3 py-2 bg-[#0F1419] border border-white/15 rounded-lg text-sm font-mono-tabular text-white uppercase tracking-widest focus:outline-none focus:border-[#0066FF]"
              />
              <button
                onClick={() => joinCode && onJoinRoom(joinCode)}
                className="px-4 py-2.5 bg-[#232B36] hover:bg-[#2F3947] border border-white/15 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                参加
              </button>
            </div>
            {hud.roomCode && (
              <div className="ml-auto text-sm font-mono-tabular text-slate-200">
                ルームコード: <span className="font-bold text-[#38BDF8] tracking-widest">{hud.roomCode}</span>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
          {/* Left Column: Player Profile, Team, Roster */}
          <div className="lg:col-span-4 space-y-5">
            <div className="p-4 bg-[#171C23] border border-white/10 rounded-xl space-y-3">
              <label className="block text-xs font-mono-tabular text-slate-400">PLAYER NAME</label>
              <input
                value={playerName}
                onChange={(e) => onNameChange(e.target.value)}
                maxLength={16}
                className="w-full px-3 py-2.5 bg-[#0F1419] border border-white/15 rounded-lg text-sm font-semibold text-white focus:outline-none focus:border-[#FF4D2A]"
              />

              <div className="text-xs font-mono-tabular text-slate-400 pt-2">TEAM</div>
              <div className="grid grid-cols-2 gap-2">
                {[Team.ORANGE, Team.BLUE].map(t => (
                  <button
                    key={t}
                    onClick={() => onLoadoutChange(t, localWeapon, localInk)}
                    className={`py-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      localTeam === t
                        ? 'text-white border-white'
                        : 'text-slate-300 border-white/10 bg-[#0F1419]'
                    }`}
                    style={localTeam === t ? { backgroundColor: TEAM_COLORS[t].main } : undefined}
                  >
                    {TEAM_COLORS[t].nameJa}
                  </button>
                ))}
              </div>

              {hud.isOnline && (
                <button
                  onClick={toggleReady}
                  className={`w-full py-2.5 mt-2 rounded-lg text-xs font-bold tracking-wider transition-colors cursor-pointer ${
                    isReady ? 'bg-emerald-600 text-white' : 'bg-[#232B36] text-slate-200 hover:bg-[#2E3846]'
                  }`}
                >
                  {isReady ? 'READY 完了' : 'READY にする'}
                </button>
              )}
            </div>

            {/* Roster */}
            <div className="p-4 bg-[#171C23] border border-white/10 rounded-xl">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-xs font-mono-tabular text-slate-400">
                  <Users className="w-4 h-4" />
                  PLAYERS ({hud.lobbyMembers.length}/4)
                </div>
              </div>
              <div className="space-y-2">
                {hud.lobbyMembers.map(m => (
                  <div key={m.id} className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0F1419] rounded-lg border border-white/8 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: TEAM_COLORS[m.team].main }} />
                      <span className="font-semibold text-white truncate">{m.name}</span>
                      <span className="text-slate-500 font-mono-tabular">{m.isBot ? m.difficulty : 'HUMAN'}</span>
                    </div>
                    <div className="font-mono-tabular text-slate-400 shrink-0">
                      {WEAPONS[m.weapon]?.nameJa.slice(0, 5)}
                      {!m.isBot && m.ping > 0 ? ` · ${m.ping}ms` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* CPU Settings */}
            <div className="p-4 bg-[#171C23] border border-white/10 rounded-xl space-y-3">
              <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-400">
                <span>CPU OPPONENTS</span>
                <span className="text-white">{config.botCount}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[0, 1, 2, 3].map(n => (
                  <button
                    key={n}
                    onClick={() => onConfigChange({ botCount: n })}
                    className={`py-2 rounded-md text-xs font-bold cursor-pointer ${
                      config.botCount === n ? 'bg-[#FF4D2A] text-white' : 'bg-[#0F1419] text-slate-300 border border-white/10'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="text-xs font-mono-tabular text-slate-400 pt-1">CPU DIFFICULTY</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {DIFF_LIST.map(d => (
                  <button
                    key={d}
                    onClick={() => onConfigChange({ botDifficulty: d })}
                    className={`py-2 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                      config.botDifficulty === d ? 'bg-[#0066FF] text-white' : 'bg-[#0F1419] text-slate-300 border border-white/10'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Weapon, Ink Physics Module, Mode, Map */}
          <div className="lg:col-span-8 space-y-5">
            {/* Game Mode */}
            <div className="p-4 bg-[#171C23] border border-white/10 rounded-xl">
              <div className="text-xs font-mono-tabular text-slate-400 mb-3">GAME MODE · 全4種</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {GAME_MODES.map(m => (
                  <button
                    key={m.id}
                    onClick={() => onConfigChange({ mode: m.id })}
                    className={`p-3 text-left rounded-lg border transition-colors cursor-pointer ${
                      config.mode === m.id
                        ? 'bg-[#202938] border-[#FF4D2A]'
                        : 'bg-[#0F1419] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="font-display font-bold text-lg text-white leading-tight">{m.name}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{m.nameJa} · {m.durationSec}s</div>
                    <div className="text-xs text-slate-300 mt-1">{m.description}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Map Selector */}
            <div className="p-4 bg-[#171C23] border border-white/10 rounded-xl">
              <div className="text-xs font-mono-tabular text-slate-400 mb-3">ARENA MAP · 全10種</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {MAP_LIST.map(mp => (
                  <button
                    key={mp.id}
                    onClick={() => onConfigChange({ map: mp.id })}
                    className={`p-3 text-left rounded-lg border transition-colors cursor-pointer ${
                      config.map === mp.id
                        ? 'bg-[#202938] border-[#0066FF]'
                        : 'bg-[#0F1419] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div
                      className="h-2.5 w-full rounded-sm mb-2"
                      style={{ background: `linear-gradient(90deg, ${mp.bgTop}, ${mp.accent}, ${mp.bgBottom})` }}
                    />
                    <div className="font-display font-bold text-base text-white truncate">{mp.name}</div>
                    <div className="text-[11px] text-slate-400">{mp.nameJa} · {mp.theme}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Weapon Selector */}
            <div className="p-4 bg-[#171C23] border border-white/10 rounded-xl">
              <div className="text-xs font-mono-tabular text-slate-400 mb-3">WEAPON · 全16種</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {WEAPONS.map(w => (
                  <button
                    key={w.id}
                    onClick={() => onLoadoutChange(localTeam, w.id, localInk)}
                    className={`p-2.5 text-left rounded-lg border transition-colors cursor-pointer ${
                      localWeapon === w.id
                        ? 'bg-[#202938] border-[#FF4D2A]'
                        : 'bg-[#0F1419] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-bold text-white truncate">{w.nameJa}</div>
                    <div className="text-[10px] font-mono-tabular text-slate-400 mt-0.5">
                      ATK {w.atk} · PNT {w.paint} · CMB {w.combo}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Ink Physics Module */}
            <div className="p-4 bg-[#171C23] border border-white/10 rounded-xl">
              <div className="text-xs font-mono-tabular text-slate-400 mb-3">INK PHYSICS MODULE · 全13種</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {INK_LIST.map(ink => (
                  <button
                    key={ink.id}
                    onClick={() => onLoadoutChange(localTeam, localWeapon, ink.id)}
                    className={`p-2.5 text-left rounded-lg border transition-colors cursor-pointer ${
                      localInk === ink.id
                        ? 'bg-[#202938] border-white'
                        : 'bg-[#0F1419] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-white truncate">{ink.nameJa}</span>
                      <span className="font-mono-tabular text-[11px] font-bold" style={{ color: ink.badgeColor }}>
                        {ink.accentSymbol}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1 line-clamp-2">{ink.effect}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
