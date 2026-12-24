import { useGameStore } from '../store/gameStore';
import { MAP_DEFS, MAP_LIST } from '../game/shared/maps';
import { WEAPON_LIST, WEAPONS } from '../game/shared/weapons';
import type { Difficulty, GraphicsQuality, MapId, MatchConfig, WeaponId } from '../game/shared/types';
import { gameAudio } from '../game/client/audio';
import { ArrowLeft, Copy, Crosshair, Play, Settings2, Users, Wrench } from 'lucide-react';
import { useState } from 'react';

interface MenusProps {
  onStartLocal: (cfg: MatchConfig) => void;
  onCreateRoom: (cfg: MatchConfig) => void;
  onJoinRoom: (code: string, cfg: MatchConfig) => void;
  onUpdateRoom: (cfg: Partial<{ mapId: MapId; matchMinutes: 3 | 4 | 5; cpuBackfill: boolean; cpuDifficulty: Difficulty; weaponId: WeaponId }>) => void;
  onStartOnline: () => void;
  onLeaveRoom: () => void;
  onReturnTitle: () => void;
  onQualityChange: (q: GraphicsQuality) => void;
}

export function Menus({
  onStartLocal,
  onCreateRoom,
  onJoinRoom,
  onUpdateRoom,
  onStartOnline,
  onLeaveRoom,
  onReturnTitle,
  onQualityChange,
}: MenusProps) {
  const store = useGameStore();
  const [copied, setCopied] = useState(false);

  const currentCfg: MatchConfig = {
    mode: store.mode,
    mapId: store.mapId,
    weaponId: store.weaponId,
    matchMinutes: store.matchMinutes,
    cpuCount: store.cpuCount,
    cpuDifficulty: store.cpuDifficulty,
    cpuBackfill: store.cpuBackfill,
    roomCode: store.roomCodeInput,
    playerName: store.settings.playerName,
  };

  const click = (fn: () => void) => () => {
    gameAudio.unlock();
    gameAudio.playUiClick();
    fn();
  };

  if (store.screen === 'playing') return null;

  // --- TITLE SCREEN ---
  if (store.screen === 'title') {
    return (
      <div className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-12 pointer-events-none">
        {/* Top subtle accent scrim */}
        <div className="flex items-center justify-between">
          <div className="text-xs font-display tracking-[0.26em] text-sky-300/90">
            V1.0 · DIMENSION BREAK
          </div>
          <div className="text-xs font-mono-tab text-slate-300/80">
            {store.onlineAvailable ? 'ONLINE SERVER READY' : 'LOCAL CPU MODE'}
          </div>
        </div>

        {/* Center-Left Hero Title & Primary Navigation */}
        <div className="pointer-events-auto max-w-xl bg-slate-950/76 border border-white/15 p-8">
          <div className="text-xs font-display tracking-[0.28em] text-purple-300 mb-2">
            2D × 3D TACTICAL ARENA SHOOTER
          </div>
          <h1 className="font-display text-5xl md:text-6xl font-bold tracking-tight text-white leading-[0.95] text-balance">
            DIMENSION
            <br />
            <span className="text-sky-400">GUNNERS</span>
          </h1>
          <p className="text-sm text-slate-300 mt-4 leading-relaxed max-w-md">
            通常時は2D横スクロール銃撃戦。Shiftで3D空間へ切り替えて障害物の裏へ回り込み、敵の銃を奪い合え。
          </p>

          <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={click(() => {
                store.setMode('local');
                store.setScreen('lobby');
              })}
              className="flex items-center justify-center gap-2 px-5 py-3 bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-sm font-bold tracking-[0.14em] whitespace-nowrap transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>PLAY</span>
            </button>

            <button
              type="button"
              onClick={click(() => {
                store.setMode('online');
                store.setOnlineError(null);
                store.setScreen('lobby');
              })}
              className="flex items-center justify-center gap-2 px-5 py-3 bg-purple-600 hover:bg-purple-500 text-white font-display text-sm font-bold tracking-[0.14em] whitespace-nowrap transition-colors"
            >
              <Users className="w-4 h-4" />
              <span>ONLINE</span>
            </button>

            <button
              type="button"
              onClick={click(() => {
                store.setMode('training');
                onStartLocal({ ...currentCfg, mode: 'training', cpuCount: 2 });
              })}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900/90 hover:bg-slate-800 border border-white/20 text-white font-display text-xs font-semibold tracking-[0.16em] whitespace-nowrap transition-colors"
            >
              <Crosshair className="w-4 h-4 text-sky-300" />
              <span>TRAINING</span>
            </button>

            <button
              type="button"
              onClick={click(() => store.setScreen('weapons'))}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900/90 hover:bg-slate-800 border border-white/20 text-white font-display text-xs font-semibold tracking-[0.16em] whitespace-nowrap transition-colors"
            >
              <Wrench className="w-4 h-4 text-amber-300" />
              <span>WEAPONS</span>
            </button>
          </div>

          <div className="mt-3">
            <button
              type="button"
              onClick={click(() => store.setScreen('settings'))}
              className="inline-flex items-center gap-1.5 text-xs font-display tracking-[0.16em] text-slate-300 hover:text-white transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>SETTINGS</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-300/80 font-display tracking-wider">
          <span>最大8人対戦</span>
          <span>·</span>
          <span>全10種武器</span>
          <span>·</span>
          <span>3マップ</span>
          <span>·</span>
          <span>PC / iPad対応</span>
        </div>
      </div>
    );
  }

  // --- WEAPONS ARSENAL ---
  if (store.screen === 'weapons') {
    return (
      <div className="fixed inset-0 z-20 flex flex-col bg-slate-950/92 p-6 md:p-10 overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-white/12 pb-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={click(() => store.setScreen('title'))}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-white/20 hover:border-white/50 text-xs font-display font-semibold text-white whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>戻る</span>
            </button>
            <h2 className="font-display text-2xl font-bold tracking-[0.12em] text-white">
              WEAPONS ARSENAL (全10種)
            </h2>
          </div>
          <span className="text-xs font-display text-slate-400">
            選択中: <strong className="text-sky-300">{store.weaponId}</strong>
          </span>
        </div>

        <div className="dg-scroll flex-1 overflow-y-auto mt-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 pb-4">
          {WEAPON_LIST.map((wid) => {
            const w = WEAPONS[wid];
            const selected = store.weaponId === wid;
            const dmgPct = Math.min(100, (w.damage * w.pellets) / 90 * 100);
            const ratePct = Math.min(100, (w.fireRate / 12) * 100);
            const rngPct = Math.min(100, (w.range / 62) * 100);
            return (
              <button
                key={wid}
                type="button"
                onClick={click(() => store.setWeaponId(wid))}
                className={`text-left p-4 border transition-colors flex flex-col justify-between ${
                  selected
                    ? 'border-sky-400 bg-sky-950/45'
                    : 'border-white/12 bg-slate-900/75 hover:border-white/35'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display font-bold text-base tracking-wider" style={{ color: w.color }}>
                      {w.name}
                    </span>
                    <span className="font-mono-tab text-[11px] text-slate-400">{w.magSize}発</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{w.nameJa}</div>
                  <p className="text-xs text-slate-200 mt-2 leading-relaxed">{w.shortDesc}</p>
                  <div className="text-[11px] font-display font-semibold text-amber-300 mt-2">
                    {w.special}
                  </div>
                </div>

                <div className="mt-4 space-y-1.5 text-[10px] font-mono-tab text-slate-400">
                  <div>
                    <div className="flex justify-between"><span>DMG</span><span>{w.damage}{w.pellets > 1 ? `×${w.pellets}` : ''}</span></div>
                    <div className="h-1 bg-slate-800"><div className="h-full" style={{ width: `${dmgPct}%`, backgroundColor: w.color }} /></div>
                  </div>
                  <div>
                    <div className="flex justify-between"><span>RATE</span><span>{w.fireRate}/s</span></div>
                    <div className="h-1 bg-slate-800"><div className="h-full bg-slate-300" style={{ width: `${ratePct}%` }} /></div>
                  </div>
                  <div>
                    <div className="flex justify-between"><span>RANGE</span><span>{w.range}m</span></div>
                    <div className="h-1 bg-slate-800"><div className="h-full bg-sky-400" style={{ width: `${rngPct}%` }} /></div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // --- SETTINGS ---
  if (store.screen === 'settings') {
    const s = store.settings;
    return (
      <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/90 p-6">
        <div className="w-full max-w-lg bg-slate-900 border border-white/15 p-6">
          <div className="flex items-center justify-between border-b border-white/12 pb-3 mb-5">
            <h2 className="font-display text-xl font-bold tracking-[0.14em] text-white">SETTINGS</h2>
            <button
              type="button"
              onClick={click(() => store.setScreen('title'))}
              className="px-3 py-1 border border-white/20 text-xs font-display text-slate-200 hover:text-white"
            >
              閉じる
            </button>
          </div>

          <div className="space-y-5 text-sm">
            <div>
              <label className="block text-xs font-display text-slate-400 mb-1.5">プレイヤー名</label>
              <input
                type="text"
                maxLength={14}
                value={s.playerName}
                onChange={(e) => store.updateSettings({ playerName: e.target.value })}
                className="w-full px-3 py-2 bg-slate-950 border border-white/20 text-white font-display tracking-wider focus:outline-none focus:border-sky-400"
              />
            </div>

            <div>
              <span className="block text-xs font-display text-slate-400 mb-1.5">描画品質</span>
              <div className="grid grid-cols-3 gap-2">
                {(['LOW', 'MEDIUM', 'HIGH'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={click(() => {
                      store.updateSettings({ quality: q });
                      onQualityChange(q);
                    })}
                    className={`py-2 border font-display text-xs font-bold tracking-wider ${
                      s.quality === q
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-white/15 bg-slate-950 text-slate-400'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-display text-slate-400 mb-1.5">
                <span>音量</span>
                <span className="font-mono-tab">{Math.round(s.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  gameAudio.volume = v;
                  store.updateSettings({ volume: v });
                }}
                className="w-full accent-sky-400"
              />
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-4">
              <span className="text-xs font-display text-slate-200">iPad / タッチ操作HUDを表示</span>
              <button
                type="button"
                onClick={click(() => store.updateSettings({ showTouchControls: !s.showTouchControls }))}
                className={`px-4 py-1.5 border text-xs font-display font-bold ${
                  s.showTouchControls
                    ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                    : 'border-white/20 bg-slate-950 text-slate-400'
                }`}
              >
                {s.showTouchControls ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- PRE-MATCH LOBBY (Local & Online) ---
  if (store.screen === 'lobby') {
    const isOnline = store.mode === 'online';
    const room = store.roomInfo;
    const isHost = !room || room.hostId === store.hud.localId;

    return (
      <div className="fixed inset-0 z-20 flex flex-col bg-slate-950/92 p-5 md:p-8 overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/12 pb-3 mb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={click(() => {
                if (room) onLeaveRoom();
                else store.setScreen('title');
              })}
              className="flex items-center gap-1 px-3 py-1.5 border border-white/20 hover:border-white/50 text-xs font-display font-semibold text-white whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>戻る</span>
            </button>
            <h2 className="font-display text-xl md:text-2xl font-bold tracking-[0.12em] text-white">
              {isOnline ? 'ONLINE LOBBY (最大8人)' : 'MATCH SETUP'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={click(() => store.setMode('local'))}
              className={`px-3 py-1.5 border text-xs font-display font-bold whitespace-nowrap ${
                !isOnline ? 'border-sky-400 bg-sky-500/25 text-sky-200' : 'border-white/15 text-slate-400'
              }`}
            >
              LOCAL CPU
            </button>
            <button
              type="button"
              onClick={click(() => store.setMode('online'))}
              className={`px-3 py-1.5 border text-xs font-display font-bold whitespace-nowrap ${
                isOnline ? 'border-purple-400 bg-purple-500/25 text-purple-200' : 'border-white/15 text-slate-400'
              }`}
            >
              ONLINE
            </button>
          </div>
        </div>

        <div className="dg-scroll flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-3 gap-6 pb-4">
          {/* Column 1: Map Selection */}
          <div className="space-y-3">
            <h3 className="font-display text-xs font-bold tracking-[0.18em] text-slate-400">
              マップ選択
            </h3>
            {MAP_LIST.map((mid) => {
              const m = MAP_DEFS[mid];
              const active = (room ? room.mapId : store.mapId) === mid;
              return (
                <button
                  key={mid}
                  type="button"
                  disabled={isOnline && Boolean(room) && !isHost}
                  onClick={click(() => {
                    store.setMapId(mid);
                    if (room) onUpdateRoom({ mapId: mid });
                  })}
                  className={`w-full text-left p-4 border transition-colors ${
                    active
                      ? 'border-sky-400 bg-sky-950/45'
                      : 'border-white/12 bg-slate-900/75 hover:border-white/35'
                  }`}
                >
                  <div className="font-display font-bold text-base tracking-wider text-white">{m.name}</div>
                  <div className="text-xs text-slate-300 mt-1 leading-relaxed">{m.subtitle}</div>
                </button>
              );
            })}
          </div>

          {/* Column 2: Weapon Selection */}
          <div className="space-y-3">
            <h3 className="font-display text-xs font-bold tracking-[0.18em] text-slate-400">
              初期武器選択 (10種)
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {WEAPON_LIST.map((wid) => {
                const w = WEAPONS[wid];
                const active = store.weaponId === wid;
                return (
                  <button
                    key={wid}
                    type="button"
                    onClick={click(() => {
                      store.setWeaponId(wid);
                      if (room) onUpdateRoom({ weaponId: wid });
                    })}
                    className={`p-2.5 text-left border transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-950/35'
                        : 'border-white/12 bg-slate-900/75 hover:border-white/30'
                    }`}
                  >
                    <div className="font-display text-xs font-bold tracking-wider truncate" style={{ color: w.color }}>
                      {w.name}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{w.nameJa}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Column 3: Rules / Online Room / Start */}
          <div className="space-y-4 bg-slate-900/75 border border-white/12 p-4 flex flex-col justify-between">
            <div className="space-y-4">
              {isOnline && (
                <div className="space-y-3 border-b border-white/12 pb-4">
                  <h3 className="font-display text-xs font-bold tracking-[0.18em] text-purple-300">
                    オンラインルーム
                  </h3>
                  {!room ? (
                    <>
                      <button
                        type="button"
                        onClick={click(() => onCreateRoom(currentCfg))}
                        className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-display text-xs font-bold tracking-[0.16em]"
                      >
                        ルームを作成する
                      </button>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="ルームコード6桁"
                          value={store.roomCodeInput}
                          onChange={(e) => store.setRoomCodeInput(e.target.value)}
                          className="flex-1 px-3 py-2 bg-slate-950 border border-white/20 text-white font-mono-tab text-sm tracking-widest uppercase focus:outline-none focus:border-purple-400"
                        />
                        <button
                          type="button"
                          onClick={click(() => onJoinRoom(store.roomCodeInput, currentCfg))}
                          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-white/20 text-white font-display text-xs font-bold whitespace-nowrap"
                        >
                          参加
                        </button>
                      </div>
                      {store.onlineError && (
                        <div className="text-xs text-rose-400">{store.onlineError}</div>
                      )}
                    </>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between bg-slate-950 border border-purple-400/50 px-3 py-2">
                        <div>
                          <div className="text-[10px] font-display text-purple-300">ROOM CODE</div>
                          <div className="font-mono-tab text-xl font-bold tracking-[0.2em] text-white">
                            {room.code}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(room.code);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 1500);
                          }}
                          className="flex items-center gap-1 px-2.5 py-1 border border-white/20 text-xs font-display text-slate-200 hover:text-white"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copied ? 'COPIED' : 'COPY'}</span>
                        </button>
                      </div>
                      <div className="text-xs text-slate-300 font-display">
                        参加者 ({room.playerCount}/{room.maxPlayers}):
                      </div>
                      <div className="space-y-1">
                        {room.members.map((m) => (
                          <div key={m.id} className="flex justify-between text-xs px-2 py-1 bg-slate-950/60 border border-white/10">
                            <span style={{ color: m.color }} className="font-semibold">{m.name}</span>
                            <span className="text-slate-400 font-mono-tab">{m.weaponId}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="text-xs font-display text-slate-400 mb-1.5">試合時間</div>
                <div className="grid grid-cols-3 gap-2">
                  {([3, 4, 5] as const).map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={click(() => {
                        store.setMatchMinutes(min);
                        if (room) onUpdateRoom({ matchMinutes: min });
                      })}
                      className={`py-2 border font-mono-tab text-xs font-bold ${
                        (room ? room.matchMinutes : store.matchMinutes) === min
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-white/15 bg-slate-950 text-slate-400'
                      }`}
                    >
                      {min} 分
                    </button>
                  ))}
                </div>
              </div>

              {!isOnline ? (
                <div>
                  <div className="flex justify-between text-xs font-display text-slate-400 mb-1.5">
                    <span>CPU人数</span>
                    <span className="font-mono-tab text-white">{store.cpuCount} 人</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={7}
                    value={store.cpuCount}
                    onChange={(e) => store.setCpuCount(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-display text-slate-300">CPU補充</span>
                  <button
                    type="button"
                    onClick={click(() => {
                      const next = !(room ? room.cpuBackfill : store.cpuBackfill);
                      store.setCpuBackfill(next);
                      if (room) onUpdateRoom({ cpuBackfill: next });
                    })}
                    className={`px-3 py-1 border text-xs font-display font-bold ${
                      (room ? room.cpuBackfill : store.cpuBackfill)
                        ? 'border-purple-400 bg-purple-500/25 text-purple-200'
                        : 'border-white/20 bg-slate-950 text-slate-400'
                    }`}
                  >
                    {(room ? room.cpuBackfill : store.cpuBackfill) ? 'ON' : 'OFF'}
                  </button>
                </div>
              )}

              <div>
                <div className="text-xs font-display text-slate-400 mb-1.5">CPU難易度</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['EASY', 'NORMAL', 'HARD'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={click(() => {
                        store.setCpuDifficulty(d);
                        if (room) onUpdateRoom({ cpuDifficulty: d });
                      })}
                      className={`py-2 border font-display text-xs font-bold ${
                        (room ? room.cpuDifficulty : store.cpuDifficulty) === d
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-white/15 bg-slate-950 text-slate-400'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              {!isOnline ? (
                <button
                  type="button"
                  onClick={click(() => onStartLocal(currentCfg))}
                  className="w-full py-3.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-sm font-bold tracking-[0.18em] transition-colors"
                >
                  対戦開始
                </button>
              ) : room && isHost ? (
                <button
                  type="button"
                  onClick={click(onStartOnline)}
                  className="w-full py-3.5 bg-purple-500 hover:bg-purple-400 text-white font-display text-sm font-bold tracking-[0.18em] transition-colors"
                >
                  オンライン対戦開始
                </button>
              ) : room ? (
                <div className="py-3 text-center text-xs font-display text-slate-300 border border-white/10">
                  ホストの開始を待機中…
                </div>
              ) : (
                <button
                  type="button"
                  onClick={click(() => {
                    store.setMode('local');
                    onStartLocal({ ...currentCfg, mode: 'local' });
                  })}
                  className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 border border-white/20 text-slate-200 font-display text-xs font-bold tracking-wider"
                >
                  ローカルCPU対戦ですぐ遊ぶ
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- RESULTS SCREEN ---
  if (store.screen === 'results') {
    const rows = store.hud.results;
    return (
      <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/90 p-6">
        <div className="w-full max-w-2xl bg-slate-900 border border-white/15 p-6">
          <div className="font-display text-xs tracking-[0.22em] text-sky-400 mb-1">MATCH COMPLETE</div>
          <h2 className="font-display text-3xl font-bold text-white tracking-wider mb-5">戦績リザルト</h2>

          <div className="border border-white/12 divide-y divide-white/10">
            <div className="grid grid-cols-12 px-4 py-2 text-[11px] font-display text-slate-400 bg-slate-950/60">
              <span className="col-span-1">#</span>
              <span className="col-span-5">プレイヤー</span>
              <span className="col-span-2 text-right">KO</span>
              <span className="col-span-1 text-right">D</span>
              <span className="col-span-2 text-right">強奪</span>
              <span className="col-span-1 text-right">回避</span>
            </div>
            {rows.map((r, i) => (
              <div
                key={r.id}
                className={`grid grid-cols-12 px-4 py-2.5 text-sm font-mono-tab items-center ${
                  r.id === store.hud.localId ? 'bg-sky-950/45' : ''
                }`}
              >
                <span className="col-span-1 text-slate-400">{i + 1}</span>
                <span className="col-span-5 font-display font-bold truncate" style={{ color: r.color }}>
                  {r.name} {r.isBot ? <span className="text-[10px] text-slate-400">CPU</span> : null}
                </span>
                <span className="col-span-2 text-right font-bold text-white">{r.ko}</span>
                <span className="col-span-1 text-right text-slate-400">{r.deaths}</span>
                <span className="col-span-2 text-right text-amber-300">{r.steals}</span>
                <span className="col-span-1 text-right text-purple-300">{r.dodges}</span>
              </div>
            ))}
          </div>

          <div className="mt-6 flex gap-3 justify-end">
            <button
              type="button"
              onClick={click(onReturnTitle)}
              className="px-5 py-2.5 border border-white/25 text-white font-display text-xs font-bold tracking-wider hover:border-white/55"
            >
              タイトルへ
            </button>
            <button
              type="button"
              onClick={click(() => {
                if (store.mode === 'online' && store.roomInfo) {
                  store.setScreen('lobby');
                } else {
                  onStartLocal(currentCfg);
                }
              })}
              className="px-6 py-2.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-xs font-bold tracking-wider"
            >
              もう一度プレイ
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
