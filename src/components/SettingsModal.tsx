import { X, Volume2, VolumeX } from 'lucide-react';
import { CpuDifficulty, GameMode, MapId, MODE_INFO } from '../../shared/types';
import { MAP_LIST } from '../../shared/maps';

export interface GameSettings {
  soundEnabled: boolean;
  touchMode: 'auto' | 'always' | 'off';
  cpuDifficulty: CpuDifficulty;
  localMode: GameMode;
  localMap: MapId;
  localPlayerCount: number;
  casualEvents: boolean;
}

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#091812]/78 p-4">
      <div className="chalk-surface flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-sm">
        <div className="flex items-center justify-between border-b border-[#F2F0E6]/25 px-5 py-3.5">
          <h2 className="text-2xl font-bold tracking-wide text-[#88DE9D]" style={{ fontFamily: 'var(--font-display)' }}>
            SETTINGS
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="chalk-btn flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm"
            aria-label="閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="chalk-scroll flex-1 space-y-5 overflow-y-auto p-5 text-sm">
          {/* Sound */}
          <div className="flex items-center justify-between">
            <span>効果音（Web Audio）</span>
            <button
              type="button"
              onClick={() => onChange({ ...settings, soundEnabled: !settings.soundEnabled })}
              className="chalk-btn flex cursor-pointer items-center gap-2 rounded-sm px-4 py-1.5 text-xs font-semibold"
            >
              {settings.soundEnabled ? <Volume2 className="h-4 w-4 text-[#88DE9D]" /> : <VolumeX className="h-4 w-4 text-[#EF6F6C]" />}
              <span>{settings.soundEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          {/* Touch Controls */}
          <div>
            <div className="mb-2 text-xs font-semibold text-[#F2F0E6]/80">タッチ操作ボタン（iPad / スマホ）</div>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['auto', '自動判定'],
                ['always', '常に表示'],
                ['off', '非表示'],
              ] as const).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChange({ ...settings, touchMode: val })}
                  className={`cursor-pointer rounded-sm border py-2 text-xs font-medium ${
                    settings.touchMode === val
                      ? 'border-[#F7D560] bg-[#F7D560]/18 text-[#FFF6CF]'
                      : 'border-[#F2F0E6]/25 bg-[#122A20] text-[#F2F0E6]/80'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* CPU Difficulty */}
          <div>
            <div className="mb-2 text-xs font-semibold text-[#F2F0E6]/80">CPU難易度</div>
            <div className="grid grid-cols-3 gap-2">
              {(['easy', 'normal', 'hard'] as CpuDifficulty[]).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => onChange({ ...settings, cpuDifficulty: diff })}
                  className={`cursor-pointer rounded-sm border py-2 text-xs font-bold uppercase ${
                    settings.cpuDifficulty === diff
                      ? 'border-[#F7D560] bg-[#F7D560]/18 text-[#FFF6CF]'
                      : 'border-[#F2F0E6]/25 bg-[#122A20] text-[#F2F0E6]/80'
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
          </div>

          {/* Local Mode */}
          <div>
            <div className="mb-2 text-xs font-semibold text-[#F2F0E6]/80">ローカル戦モード</div>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(MODE_INFO) as GameMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChange({ ...settings, localMode: m })}
                  className={`cursor-pointer rounded-sm border px-3 py-2 text-left text-xs ${
                    settings.localMode === m
                      ? 'border-[#F7D560] bg-[#F7D560]/18 text-[#FFF6CF]'
                      : 'border-[#F2F0E6]/25 bg-[#122A20] text-[#F2F0E6]/80'
                  }`}
                >
                  <div className="font-bold">{MODE_INFO[m].label}</div>
                  <div className="text-[11px] opacity-75">{MODE_INFO[m].targetLabel}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Local Map */}
          <div>
            <div className="mb-2 text-xs font-semibold text-[#F2F0E6]/80">ローカル戦マップ</div>
            <div className="grid grid-cols-2 gap-2">
              {MAP_LIST.map((mp) => (
                <button
                  key={mp.id}
                  type="button"
                  onClick={() => onChange({ ...settings, localMap: mp.id })}
                  className={`cursor-pointer rounded-sm border px-3 py-2 text-left text-xs ${
                    settings.localMap === mp.id
                      ? 'border-[#F7D560] bg-[#F7D560]/18 text-[#FFF6CF]'
                      : 'border-[#F2F0E6]/25 bg-[#122A20] text-[#F2F0E6]/80'
                  }`}
                >
                  <div className="font-bold">{mp.name}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Player count + Casual Events */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[#F2F0E6]/80">対戦人数（CPU含む）</div>
              <div className="flex items-center gap-1.5">
                {[2, 4, 6, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onChange({ ...settings, localPlayerCount: n })}
                    className={`flex-1 cursor-pointer rounded-sm border py-1.5 font-mono text-xs tabular-nums ${
                      settings.localPlayerCount === n
                        ? 'border-[#F7D560] bg-[#F7D560]/18 text-[#FFF6CF]'
                        : 'border-[#F2F0E6]/25 bg-[#122A20]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold text-[#F2F0E6]/80">ランダムイベント</div>
              <button
                type="button"
                onClick={() => onChange({ ...settings, casualEvents: !settings.casualEvents })}
                className={`w-full cursor-pointer rounded-sm border py-1.5 text-xs font-semibold ${
                  settings.casualEvents
                    ? 'border-[#F7D560] bg-[#F7D560]/18 text-[#FFF6CF]'
                    : 'border-[#F2F0E6]/25 bg-[#122A20] text-[#F2F0E6]/70'
                }`}
              >
                {settings.casualEvents ? 'ON（カジュアル）' : 'OFF'}
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-[#F2F0E6]/25 px-5 py-3">
          <button type="button" onClick={onClose} className="chalk-btn-primary cursor-pointer rounded-sm px-6 py-2 text-sm font-semibold">
            完了
          </button>
        </div>
      </div>
    </div>
  );
}
