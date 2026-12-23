import { useEffect, useState } from 'react';
import { ArrowLeft, Copy, Check, Play, Users, Plus, LogIn, Zap, Eye, RefreshCw } from 'lucide-react';
import {
  CpuDifficulty,
  GameMode,
  MapId,
  MODE_INFO,
  PlayerCustomization,
  PublicRoomSummary,
  RoomInfo,
} from '../../shared/types';
import { MAP_LIST, MAPS } from '../../shared/maps';
import { WEAPONS } from '../../shared/weapons';
import { WeaponIcon } from './WeaponIcon';

interface LobbyScreenProps {
  room: RoomInfo | null;
  selfId: string | null;
  connected: boolean;
  customization: PlayerCustomization;
  errorMsg: string | null;
  publicRooms: PublicRoomSummary[];
  onRefreshRooms: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onSpectateRoom: (code: string) => void;
  onQuickMatch: () => void;
  onLeaveRoom: () => void;
  onBackTitle: () => void;
  onOpenWeapons: () => void;
  onToggleReady: (ready: boolean) => void;
  onSwitchTeam: (team: number) => void;
  onUpdateSettings: (settings: Partial<{
    mode: GameMode;
    mapId: MapId;
    cpuFill: boolean;
    cpuDifficulty: CpuDifficulty;
    casualEvents: boolean;
    targetPlayers: number;
  }>) => void;
  onStartMatch: () => void;
}

export function LobbyScreen({
  room,
  selfId,
  connected,
  errorMsg,
  publicRooms,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onSpectateRoom,
  onQuickMatch,
  onLeaveRoom,
  onBackTitle,
  onOpenWeapons,
  onToggleReady,
  onSwitchTeam,
  onUpdateSettings,
  onStartMatch,
}: LobbyScreenProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!room && connected) {
      onRefreshRooms();
      const timer = window.setInterval(onRefreshRooms, 5000);
      return () => window.clearInterval(timer);
    }
  }, [room, connected, onRefreshRooms]);

  const isHost = room && selfId ? room.hostId === selfId : false;
  const selfPlayer = room?.players.find((p) => p.id === selfId);

  const copyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0F241B]/92 p-3 sm:p-6">
      <div className="chalk-surface flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-sm">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#F2F0E6]/25 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={room ? onLeaveRoom : onBackTitle}
              className="chalk-btn flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm"
              aria-label="戻る"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h2 className="text-2xl font-bold leading-none text-[#F7D560]" style={{ fontFamily: 'var(--font-display)' }}>
                ONLINE LOBBY
              </h2>
              <div className="mt-1 text-xs text-[#F2F0E6]/70">
                {connected ? 'サーバー接続済み · 最大8人対戦 / 観戦対応' : 'サーバーに接続中...'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenWeapons}
            className="chalk-btn cursor-pointer rounded-sm px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
          >
            武器・属性を変更
          </button>
        </div>

        {errorMsg && (
          <div className="border-b border-[#EF6F6C]/40 bg-[#EF6F6C]/15 px-5 py-2 text-xs text-[#FFD3D2]">{errorMsg}</div>
        )}

        {/* Entry view (no room joined yet) */}
        {!room ? (
          <div className="chalk-scroll flex flex-1 flex-col gap-5 overflow-y-auto p-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="flex flex-col justify-center gap-3">
                <h3 className="text-xl font-semibold text-[#F2F0E6]">すぐに対戦する</h3>
                <p className="text-xs leading-relaxed text-[#F2F0E6]/75 sm:text-sm">
                  ルームを作成して友達にコードを共有するか、クイックマッチで空きルームに自動参加できます。
                </p>

                <button
                  type="button"
                  disabled={!connected}
                  onClick={onQuickMatch}
                  className="chalk-btn-primary mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-sm py-3 text-base font-bold disabled:opacity-50"
                >
                  <Zap className="h-5 w-5" />
                  <span>クイックマッチ</span>
                </button>

                <button
                  type="button"
                  disabled={!connected}
                  onClick={onCreateRoom}
                  className="chalk-btn flex cursor-pointer items-center justify-center gap-2 rounded-sm py-3 text-base font-semibold disabled:opacity-50"
                >
                  <Plus className="h-5 w-5" />
                  <span>ルームを作成</span>
                </button>
              </div>

              <div className="flex flex-col justify-center rounded-sm border border-[#F2F0E6]/25 bg-[#11261D]/70 p-4">
                <h3 className="text-base font-semibold text-[#F2F0E6]">ルームコードで参加 / 観戦</h3>
                <p className="mt-0.5 text-xs text-[#F2F0E6]/70">5文字のルームコードを入力してください</p>
                <input
                  type="text"
                  maxLength={5}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="ABCDE"
                  className="mt-3 w-full rounded-sm border-2 border-[#F2F0E6]/45 bg-[#0C1D16] px-4 py-2.5 text-center font-mono text-2xl font-bold tracking-[0.35em] text-[#F7D560] outline-none focus:border-[#F7D560]"
                />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={!connected || joinCode.length < 4}
                    onClick={() => onJoinRoom(joinCode)}
                    className="chalk-btn flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm py-2.5 text-sm font-semibold disabled:opacity-45"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>参加</span>
                  </button>
                  <button
                    type="button"
                    disabled={!connected || joinCode.length < 4}
                    onClick={() => onSpectateRoom(joinCode)}
                    className="chalk-btn flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm py-2.5 text-sm font-semibold disabled:opacity-45"
                  >
                    <Eye className="h-4 w-4 text-[#72CCF0]" />
                    <span>観戦</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live Room Directory */}
            <div className="border-t border-[#F2F0E6]/20 pt-4">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F2F0E6]/85">公開中のルーム（参加 / 観戦）</span>
                <button
                  type="button"
                  disabled={!connected}
                  onClick={onRefreshRooms}
                  className="chalk-btn flex cursor-pointer items-center gap-1 rounded-sm px-2.5 py-1 text-[11px] disabled:opacity-45"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>更新</span>
                </button>
              </div>

              {publicRooms.length === 0 ? (
                <div className="rounded-sm border border-[#F2F0E6]/18 bg-[#10251C]/55 py-6 text-center text-xs text-[#F2F0E6]/60">
                  現在アクティブなルームはありません。上のボタンから新しいルームを作成してください。
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {publicRooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between gap-2 rounded-sm border border-[#F2F0E6]/25 bg-[#122A20]/80 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-bold tracking-widest text-[#F7D560]">{r.code}</span>
                          <span className="truncate text-[#F2F0E6]/85">{r.hostName}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#F2F0E6]/65">
                          {MODE_INFO[r.mode].label} · {MAPS[r.mapId].name} · {r.playerCount}/{r.maxPlayers}人
                          {r.spectatorCount > 0 ? ` · 観戦${r.spectatorCount}` : ''}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        {r.phase === 'lobby' && r.playerCount < r.maxPlayers && (
                          <button
                            type="button"
                            onClick={() => onJoinRoom(r.code)}
                            className="chalk-btn-primary cursor-pointer rounded-sm px-2.5 py-1 text-[11px] font-bold"
                          >
                            参加
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSpectateRoom(r.code)}
                          className="chalk-btn cursor-pointer rounded-sm px-2.5 py-1 text-[11px]"
                        >
                          観戦
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Active Room View */
          <div className="chalk-scroll grid flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-[1.3fr_1fr]">
            {/* Left: Room Code & Player List */}
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between rounded-sm border-2 border-[#F7D560]/65 bg-[#11261D]/80 px-4 py-3">
                <div>
                  <div className="text-[11px] text-[#F2F0E6]/70">ROOM CODE</div>
                  <div className="font-mono text-3xl font-bold tracking-[0.28em] text-[#F7D560] tabular-nums">
                    {room.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copyCode}
                  className="chalk-btn flex cursor-pointer items-center gap-1.5 rounded-sm px-3.5 py-2 text-xs font-semibold"
                >
                  {copied ? <Check className="h-4 w-4 text-[#88DE9D]" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? 'コピー済み' : 'コピー'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between text-xs text-[#F2F0E6]/75">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4" />
                  プレイヤー一覧（{room.players.length} / {room.targetPlayers}）
                  {room.spectatorCount > 0 ? ` · 観戦 ${room.spectatorCount}` : ''}
                </span>
                {(room.mode === 'team' || room.mode === 'domination') && selfPlayer && (
                  <button
                    type="button"
                    onClick={() => onSwitchTeam(selfPlayer.team === 0 ? 1 : 0)}
                    className="chalk-btn cursor-pointer rounded-sm px-2.5 py-1 text-[11px]"
                  >
                    チーム切替（現在: {selfPlayer.team === 0 ? 'WHITE' : 'YELLOW'}）
                  </button>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-3 rounded-sm border border-[#F2F0E6]/25 bg-[#122A20]/80 p-2.5"
                  >
                    <WeaponIcon id={p.weapon} className="h-10 w-10 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 truncate text-sm font-semibold" style={{ color: p.chalkColor }}>
                        <span className="truncate">{p.name}</span>
                        {p.isHost && <span className="text-[10px] text-[#F7D560]">HOST</span>}
                      </div>
                      <div className="text-[11px] text-[#F2F0E6]/70">
                        {WEAPONS[p.weapon].name} · {p.ready || p.isHost ? '準備完了' : '待機中'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Match Settings */}
            <div className="flex flex-col gap-3.5 rounded-sm border border-[#F2F0E6]/25 bg-[#11261D]/70 p-4">
              <div className="text-sm font-semibold text-[#F2F0E6]">試合設定 {!isHost && '（ホストが変更可能）'}</div>

              <div>
                <div className="mb-1.5 text-xs text-[#F2F0E6]/70">ルール</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(MODE_INFO) as GameMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ mode: m })}
                      className={`cursor-pointer rounded-sm border px-2.5 py-2 text-left text-[11px] disabled:cursor-default ${
                        room.mode === m
                          ? 'border-[#F7D560] bg-[#F7D560]/18 text-[#FFF6CF]'
                          : 'border-[#F2F0E6]/20 bg-[#122A20] text-[#F2F0E6]/75'
                      }`}
                    >
                      <div className="font-bold">{MODE_INFO[m].label}</div>
                      <div className="opacity-75">{MODE_INFO[m].targetLabel}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-xs text-[#F2F0E6]/70">マップ</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {MAP_LIST.map((mp) => (
                    <button
                      key={mp.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ mapId: mp.id })}
                      className={`cursor-pointer rounded-sm border px-2.5 py-1.5 text-left text-[11px] font-semibold disabled:cursor-default ${
                        room.mapId === mp.id
                          ? 'border-[#F7D560] bg-[#F7D560]/18 text-[#FFF6CF]'
                          : 'border-[#F2F0E6]/20 bg-[#122A20] text-[#F2F0E6]/75'
                      }`}
                    >
                      {mp.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-xs text-[#F2F0E6]/70">目標人数（最大8人）</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[2, 4, 6, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ targetPlayers: n })}
                      className={`cursor-pointer rounded-sm border py-1.5 font-mono text-xs tabular-nums disabled:cursor-default ${
                        room.targetPlayers === n
                          ? 'border-[#F7D560] bg-[#F7D560]/18 text-[#FFF6CF]'
                          : 'border-[#F2F0E6]/20 bg-[#122A20]'
                      }`}
                    >
                      {n}人
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() => onUpdateSettings({ cpuFill: !room.cpuFill })}
                  className={`cursor-pointer rounded-sm border py-2 text-xs font-semibold disabled:cursor-default ${
                    room.cpuFill ? 'border-[#88DE9D] bg-[#88DE9D]/15 text-[#D8FBE0]' : 'border-[#F2F0E6]/20 bg-[#122A20] text-[#F2F0E6]/70'
                  }`}
                >
                  CPU補充: {room.cpuFill ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() => onUpdateSettings({ casualEvents: !room.casualEvents })}
                  className={`cursor-pointer rounded-sm border py-2 text-xs font-semibold disabled:cursor-default ${
                    room.casualEvents ? 'border-[#F7D560] bg-[#F7D560]/15 text-[#FFF6CF]' : 'border-[#F2F0E6]/20 bg-[#122A20] text-[#F2F0E6]/70'
                  }`}
                >
                  イベント: {room.casualEvents ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="mt-auto pt-2">
                {isHost ? (
                  <button
                    type="button"
                    onClick={onStartMatch}
                    className="chalk-btn-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-sm py-3.5 text-base font-bold"
                  >
                    <Play className="h-5 w-5" />
                    <span>試合スタート</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleReady(!selfPlayer?.ready)}
                    className="chalk-btn-primary w-full cursor-pointer rounded-sm py-3.5 text-base font-bold"
                  >
                    {selfPlayer?.ready ? '準備キャンセル' : '準備完了！'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
