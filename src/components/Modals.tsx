import React, { useState } from 'react';
import { ArrowLeft, Check, Copy, Crown, Lock, Play, RotateCcw, Users } from 'lucide-react';
import { DEFAULT_KEYBINDS } from '../game/config';
import { MAP_LIST } from '../game/maps';
import { getPlayerRanks } from '../game/sim';
import { evaluateTelescopeUnlock, TELESCOPE_CONFIG } from '../game/telescope';
import {
  CustomMapData,
  Difficulty,
  GameMode,
  GameSettings,
  HudSnapshot,
  Keybinds,
  MapId,
  MatchConfig,
  PLAYER_COLORS,
  PlayerProgress,
  QualityLevel,
  RoomSnapshot,
  WeaponId,
} from '../game/types';
import { WEAPON_LIST, WEAPONS_BY_ID } from '../game/weapons';
import { WeaponArtwork } from './WeaponArtwork';

/* ---------------- StatBar ---------------- */
function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-20 text-slate-400 shrink-0">{label}</span>
      <div className="flex-1 flex gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-1.5 flex-1 rounded-sm"
            style={{ backgroundColor: i <= value ? color : 'rgba(51, 65, 85, 0.7)' }}
          />
        ))}
      </div>
      <span className="w-5 text-right font-mono tabular-nums text-slate-300">{value}</span>
    </div>
  );
}

/* ---------------- 武器選択画面 ---------------- */
export function WeaponsScreen({
  progress,
  onSelectWeapon,
  onTryInTraining,
  onBack,
}: {
  progress: PlayerProgress;
  onSelectWeapon: (id: WeaponId) => void;
  onTryInTraining: (id: WeaponId) => void;
  onBack: () => void;
}) {
  const [inspectId, setInspectId] = useState<WeaponId>(progress.selectedWeapon);
  const w = WEAPONS_BY_ID[inspectId];
  const unlockedSet = new Set(progress.unlockedWeapons);
  const isUnlocked = unlockedSet.has(w.id);

  return (
    <div className="fixed inset-0 z-30 bg-[#070b14]/92 flex flex-col p-6 sm:p-10 overflow-hidden">
      <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-800 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>戻る</span>
          </button>
          <h1 className="font-display font-bold text-2xl text-white">武器選択</h1>
        </div>
        <div className="text-xs text-slate-400 tabular-nums">
          累計KO: <span className="font-mono text-white font-bold">{progress.totalKOs}</span>
          <span className="mx-2">·</span>
          解放済み:{' '}
          <span className="font-mono text-white font-bold">
            {progress.unlockedWeapons.length} / {WEAPON_LIST.length}
          </span>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6 max-w-6xl w-full mx-auto min-h-0">
        {/* 一覧 */}
        <div className="lg:col-span-5 overflow-y-auto clean-scroll pr-2 space-y-2">
          {WEAPON_LIST.map((item) => {
            const owned = unlockedSet.has(item.id);
            const active = inspectId === item.id;
            const equipped = progress.selectedWeapon === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setInspectId(item.id)}
                className={`w-full flex items-center gap-4 p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-800/80 border-sky-400/70'
                    : 'bg-slate-900/55 border-slate-800 hover:border-slate-600'
                }`}
              >
                <WeaponArtwork weaponId={item.id} className="w-14 h-9 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-400">{item.index}.</span>
                    <span className="font-display font-bold text-sm text-white truncate">
                      {item.japaneseName}
                    </span>
                    <span className="text-[11px] text-slate-500">{item.name}</span>
                    {item.category === 'SPECIAL' && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/25 border border-indigo-400/60 text-[9px] font-bold text-indigo-200">
                        SPECIAL
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {owned ? (
                      equipped ? (
                        <span className="text-sky-300 font-medium">装備中</span>
                      ) : (
                        '解放済み'
                      )
                    ) : item.id === 'telescope' ? (
                      <span className="flex items-center gap-1 text-amber-300/90">
                        <Lock className="w-3 h-3" />
                        特殊条件（{evaluateTelescopeUnlock(progress).items.filter((x) => x.done).length}/3 達成）
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-amber-300/90">
                        <Lock className="w-3 h-3" />
                        累計 {item.unlockKOs} KO で解放
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* 詳細 */}
        <div className="lg:col-span-7 overflow-y-auto clean-scroll flex flex-col justify-between bg-[#0c1220] border border-slate-800 rounded-xl p-6 sm:p-8">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-800">
              <div>
                <div className="text-xs text-slate-400 mb-1 flex items-center gap-2">
                  <span>
                    {w.index}. {w.name}
                    {w.typeLabel ? ` · ${w.typeLabel}` : ''}
                    <span className="mx-2">·</span>
                    {isUnlocked
                      ? '解放済み'
                      : w.id === 'telescope'
                        ? '特殊条件で解放'
                        : `累計 ${w.unlockKOs} KO で解放`}
                  </span>
                  {w.category === 'SPECIAL' && (
                    <span className="px-1.5 py-0.5 rounded bg-indigo-500/25 border border-indigo-400/60 text-[10px] font-bold text-indigo-200">
                      SPECIAL
                    </span>
                  )}
                </div>
                <h2 className="font-display font-extrabold text-3xl text-white">
                  {w.japaneseName}
                </h2>
              </div>
              <WeaponArtwork weaponId={w.id} className="w-36 h-20" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 py-6 border-b border-slate-800">
              <StatBar label="ダメージ" value={w.stats.damage} color={w.accent} />
              <StatBar label="反動性能" value={w.stats.recoil} color="#38BDF8" />
              <StatBar label="機動力" value={w.stats.mobility} color="#34D399" />
              <StatBar label="操作難易度" value={w.stats.difficulty} color="#F59E0B" />
            </div>

            <div className="py-5 space-y-4 text-sm">
              <div>
                <div className="text-xs font-semibold text-slate-400 mb-1">
                  通常攻撃 · {w.damageNote ?? `ダメージ ${w.damage}`} · 発射間隔 {w.fireCooldown}秒
                </div>
                <p className="text-slate-200 leading-relaxed">{w.primaryDesc}</p>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-400 mb-1">
                  特殊スキル: {w.skillName} · クールダウン {w.skillCooldown}秒
                </div>
                <p className="text-slate-200 leading-relaxed">{w.skillDesc}</p>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-400 mb-1">パッシブ能力</div>
                <p className="text-slate-200 leading-relaxed">{w.passiveDesc}</p>
              </div>

              {w.id === 'telescope' && (
                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-5 gap-1.5 text-center text-[11px]">
                    {TELESCOPE_CONFIG.lightYearTiers.map((tier) => (
                      <div
                        key={tier.label}
                        className="rounded-md border border-indigo-500/30 bg-indigo-950/35 px-1.5 py-1.5"
                      >
                        <div className="text-[10px] text-slate-400">{tier.label}</div>
                        <div className="font-mono font-bold text-indigo-200">{tier.damage}</div>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-lg border border-slate-700/80 bg-slate-900/60 p-3 space-y-2">
                    <div className="text-xs font-semibold text-amber-200">
                      解放条件（すべて達成で解放）
                    </div>
                    {evaluateTelescopeUnlock(progress).items.map((cond) => {
                      const pct = Math.min(100, Math.round((cond.current / cond.target) * 100));
                      return (
                        <div key={cond.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className={cond.done ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
                              {cond.done ? '✓ ' : ''}
                              {cond.label}
                            </span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {cond.current} / {cond.target}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                            <div
                              className="h-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: cond.done ? '#34D399' : '#818CF8',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-800">
            <button
              type="button"
              disabled={!isUnlocked}
              onClick={() => onSelectWeapon(w.id)}
              className={`px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                progress.selectedWeapon === w.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
              }`}
            >
              {progress.selectedWeapon === w.id ? '装備中' : isUnlocked ? 'この武器を装備' : '未解放'}
            </button>
            <button
              type="button"
              onClick={() => onTryInTraining(w.id)}
              className="px-5 py-2.5 rounded-lg text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 transition-colors cursor-pointer"
            >
              トレーニングで試す
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 設定画面 ---------------- */
const QUALITY_OPTIONS: QualityLevel[] = ['POTATO', 'LOW', 'MEDIUM', 'HIGH', 'ULTRA'];

export function SettingsScreen({
  settings,
  onChange,
  onBack,
}: {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onBack: () => void;
}) {
  const update = (patch: Partial<GameSettings>) => onChange({ ...settings, ...patch });

  return (
    <div className="fixed inset-0 z-30 bg-[#070b14]/92 flex items-center justify-center p-6 overflow-y-auto clean-scroll">
      <div className="w-full max-w-2xl bg-[#0c1220] border border-slate-800 rounded-xl p-6 sm:p-8">
        <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-800">
          <h1 className="font-display font-bold text-2xl text-white">設定</h1>
          <button
            type="button"
            onClick={onBack}
            className="text-sm text-slate-300 hover:text-white cursor-pointer"
          >
            完了
          </button>
        </div>

        <div className="space-y-6">
          {/* 音量 */}
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-300">音量</h2>
            {[
              { key: 'masterVolume' as const, label: 'マスター音量' },
              { key: 'seVolume' as const, label: '効果音（SE）' },
              { key: 'bgmVolume' as const, label: 'BGM' },
            ].map((row) => (
              <div key={row.key} className="flex items-center gap-4">
                <span className="w-36 text-sm text-slate-300">{row.label}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings[row.key]}
                  onChange={(e) => update({ [row.key]: parseFloat(e.target.value) })}
                  className="flex-1"
                />
                <span className="w-10 text-right font-mono text-xs tabular-nums text-slate-400">
                  {Math.round(settings[row.key] * 100)}%
                </span>
              </div>
            ))}
          </div>

          {/* 画質 */}
          <div className="pt-4 border-t border-slate-800">
            <h2 className="text-sm font-semibold text-slate-300 mb-3">画質設定</h2>
            <div className="grid grid-cols-5 gap-1.5 bg-slate-900 p-1 rounded-lg">
              {QUALITY_OPTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => update({ quality: q })}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    settings.quality === q
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-2">
              画質は見た目（星・パーティクル・発光・解像度）のみを変更し、当たり判定や物理ルールは変わりません。
            </p>
          </div>

          {/* 操作 & 表示 */}
          <div className="pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <h2 className="text-sm font-semibold text-slate-300 mb-2">操作モード</h2>
              <div className="flex gap-1 bg-slate-900 p-1 rounded-lg">
                {(
                  [
                    ['touch', 'iPad（タッチ）'],
                    ['desktop', 'PC（マウス・キー）'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => update({ controlMode: m })}
                    className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      settings.controlMode === m
                        ? 'bg-sky-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-2">
                {settings.controlMode === 'desktop'
                  ? 'PCモード：キーボード移動・マウス照準/射撃（タッチ操作UIを非表示）'
                  : 'iPadモード：左右フローティングスティックとタッチボタンで操作'}
              </p>
            </div>

            <div className="space-y-2.5 text-sm text-slate-300">
              <label className="flex items-center justify-between cursor-pointer">
                <span>カメラを向きに合わせて回転（酔いやすい場合はOFF推奨）</span>
                <input
                  type="checkbox"
                  checked={settings.cameraFollowRotation}
                  onChange={(e) => update({ cameraFollowRotation: e.target.checked })}
                  className="accent-sky-400 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>ダメージ表示</span>
                <input
                  type="checkbox"
                  checked={settings.showDamageNumbers}
                  onChange={(e) => update({ showDamageNumbers: e.target.checked })}
                  className="accent-sky-400 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>画面振動</span>
                <input
                  type="checkbox"
                  checked={settings.screenShake}
                  onChange={(e) => update({ screenShake: e.target.checked })}
                  className="accent-sky-400 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>面の法線を表示</span>
                <input
                  type="checkbox"
                  checked={settings.showHitboxes}
                  onChange={(e) => update({ showHitboxes: e.target.checked })}
                  className="accent-sky-400 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>BEST MOMENT リプレイ録画</span>
                <input
                  type="checkbox"
                  checked={settings.replayEnabled !== false}
                  onChange={(e) => update({ replayEnabled: e.target.checked })}
                  className="accent-amber-400 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>デバッグ表示（開発者向け）</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.debugMode)}
                  onChange={(e) => update({ debugMode: e.target.checked })}
                  className="accent-cyan-400 w-4 h-4"
                />
              </label>
            </div>
          </div>

          {/* キー割り当て */}
          <div className="pt-4 border-t border-slate-800">
            <h2 className="text-sm font-semibold text-slate-300 mb-3">PCキー割り当て</h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              {(
                [
                  ['orbit', 'ORBIT / 解除'],
                  ['adhesion', '重力吸着 ON/OFF'],
                  ['dash', 'ダッシュ'],
                  ['jump', 'ジャンプ'],
                  ['grab', '表面つかみ'],
                ] as Array<[keyof Keybinds, string]>
              ).map(([field, label]) => {
                const binds = settings.keybinds ?? DEFAULT_KEYBINDS;
                return (
                  <label key={field} className="space-y-1 text-slate-400">
                    <span>{label}</span>
                    <select
                      value={binds[field] ?? DEFAULT_KEYBINDS[field]}
                      onChange={(e) =>
                        update({
                          keybinds: {
                            ...DEFAULT_KEYBINDS,
                            ...(settings.keybinds ?? {}),
                            [field]: e.target.value,
                          },
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 font-mono text-xs text-white"
                    >
                      {['KeyF', 'KeyQ', 'KeyE', 'KeyG', 'KeyR', 'KeyC', 'ShiftLeft', 'Space'].map((code) => (
                        <option key={code} value={code}>
                          {code.replace('Key', '').replace('ShiftLeft', 'Shift')}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 遊び方画面 ---------------- */
export function HowToPlayScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="fixed inset-0 z-30 bg-[#070b14]/92 flex items-center justify-center p-6 overflow-y-auto clean-scroll">
      <div className="w-full max-w-2xl bg-[#0c1220] border border-slate-800 rounded-xl p-6 sm:p-8">
        <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-800">
          <h1 className="font-display font-bold text-2xl text-white">遊び方・操作方法</h1>
          <button
            type="button"
            onClick={onBack}
            className="text-sm text-slate-300 hover:text-white cursor-pointer"
          >
            戻る
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm text-slate-300">
          <div>
            <h2 className="font-display font-bold text-base text-white mb-3">PC操作</h2>
            <dl className="space-y-2">
              {[
                ['A / D', '接地面に沿って移動'],
                ['Space / W', '面の法線方向へジャンプ'],
                ['マウス', '照準'],
                ['左クリック', '通常攻撃（反動発生）'],
                ['右クリック', '武器固有スキル'],
                ['Q', '重力吸着 ON / OFF 切り替え'],
                ['F', '軌道移動（ORBIT）開始 / 解除'],
                ['E', '回避ダッシュ'],
                ['G', '表面つかみ（ラグドール復帰）'],
                ['Tab', 'スコアボード表示'],
                ['Esc', 'メニューを開く'],
              ].map(([k, d]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-slate-800/70 pb-1.5">
                  <dt className="font-mono text-xs text-sky-300">{k}</dt>
                  <dd className="text-right text-slate-300">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-bold text-base text-white mb-2">精密重力吸着</h2>
              <p className="text-slate-300 leading-relaxed">
                小惑星の多角形面にぴったり吸着できます。角を通過すると瞬時に次の壁・天井へ向きが切り替わり、カメラも向きに合わせて回転します。
              </p>
            </div>
            <div>
              <h2 className="font-display font-bold text-base text-white mb-2">無重力と射撃反動</h2>
              <p className="text-slate-300 leading-relaxed">
                Qキーで吸着を解除すると完全な無重力状態になり、下方向への落下は一切ありません。進みたい方向の逆に撃って反動で加速できます。
              </p>
            </div>
            <div>
              <h2 className="font-display font-bold text-base text-white mb-2">ラグドール復帰</h2>
              <p className="text-slate-300 leading-relaxed">
                強い攻撃を受けると0.8秒間ラグドールで吹き飛びます。復帰時には位置と速度を引き継ぎ、すぐに再吸着できます。
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 対戦ハブ ---------------- */
export function PlayHubScreen({
  progress,
  config,
  customMaps = [],
  onConfigChange,
  onUpdateProfile,
  onStartOffline,
  onCreateRoom,
  onJoinRoom,
  onOpenWeapons,
  onBack,
}: {
  progress: PlayerProgress;
  config: MatchConfig;
  customMaps?: CustomMapData[];
  onConfigChange: (c: MatchConfig) => void;
  onUpdateProfile: (patch: { playerName?: string; playerColor?: string }) => void;
  onStartOffline: () => void;
  onCreateRoom: () => Promise<string | null>;
  onJoinRoom: (code: string) => Promise<string | null>;
  onOpenWeapons: () => void;
  onBack: () => void;
}) {
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleCreate = async () => {
    setBusy(true);
    setError(null);
    const err = await onCreateRoom();
    setBusy(false);
    if (err) setError(err);
  };

  const handleJoin = async () => {
    if (!joinCode.trim()) {
      setError('4文字のルームコードを入力してください。');
      return;
    }
    setBusy(true);
    setError(null);
    const err = await onJoinRoom(joinCode.trim().toUpperCase());
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <div className="fixed inset-0 z-30 bg-[#070b14]/92 flex items-center justify-center p-5 overflow-y-auto clean-scroll">
      <div className="w-full max-w-4xl bg-[#0c1220] border border-slate-800 rounded-xl p-6 sm:p-8">
        <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-800">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>戻る</span>
            </button>
            <h1 className="font-display font-bold text-2xl text-white">対戦を開始</h1>
          </div>
          <button
            type="button"
            onClick={onOpenWeapons}
            className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-sky-400 text-xs text-slate-200 cursor-pointer"
          >
            <WeaponArtwork weaponId={progress.selectedWeapon} className="w-10 h-6" />
            <span className="font-display font-bold">
              {WEAPONS_BY_ID[progress.selectedWeapon].japaneseName}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-7 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">プレイヤー名</label>
                <input
                  type="text"
                  maxLength={18}
                  value={progress.playerName}
                  onChange={(e) => onUpdateProfile({ playerName: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">スーツカラー</label>
                <div className="flex items-center gap-2 h-[38px]">
                  {PLAYER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onUpdateProfile({ playerColor: c })}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        progress.playerColor === c ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-2">ゲームモード</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-900 p-1 rounded-lg">
                {(
                  [
                    ['quick', 'クイック (5分)'],
                    ['survival', 'サバイバル'],
                    ['free', 'フリーバトル'],
                    ['destruction_battle', '破壊バトル'],
                    ['cosmic_chaos', 'コズミックカオス'],
                    ['meteor_survival', '隕石サバイバル'],
                    ['meteor_ball', 'メテオボール'],
                    ['orbit_race', 'オービットレース'],
                    ['custom_battle', 'カスタム対戦'],
                    ['training', 'トレーニング'],
                    ['tutorial', 'チュートリアル'],
                  ] as Array<[GameMode, string]>
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onConfigChange({ ...config, mode: m })}
                    className={`py-2 px-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      config.mode === m ? 'bg-sky-400 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-2">マップ</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto clean-scroll pr-1">
                {MAP_LIST.filter((m) => m.id !== 'custom' || customMaps.length > 0).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onConfigChange({
                        ...config,
                        mapId: m.id,
                        customMapData:
                          m.id === 'custom' ? config.customMapData ?? customMaps[0] : config.customMapData,
                      })
                    }
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      config.mapId === m.id
                        ? 'bg-slate-800 border-sky-400'
                        : 'bg-slate-900/60 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="font-display font-bold text-[11px] text-white truncate">{m.name}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5 truncate">{m.subtitle}</div>
                  </button>
                ))}
              </div>
              {config.mapId === 'custom' && customMaps.length > 0 && (
                <select
                  value={config.customMapData?.id ?? customMaps[0]?.id ?? ''}
                  onChange={(e) => {
                    const found = customMaps.find((cm) => cm.id === e.target.value);
                    if (found) onConfigChange({ ...config, customMapData: found });
                  }}
                  className="mt-2 w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  {customMaps.map((cm) => (
                    <option key={cm.id} value={cm.id}>
                      {cm.name} ({cm.asteroids.length}天体)
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">CPU強さ</label>
                <select
                  value={config.cpuDifficulty}
                  onChange={(e) => onConfigChange({ ...config, cpuDifficulty: e.target.value as Difficulty })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  <option value="easy">やさしい（EASY）</option>
                  <option value="normal">ふつう（NORMAL）</option>
                  <option value="hard">むずかしい（HARD）</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">参加人数</label>
                <select
                  value={config.maxPlayers}
                  onChange={(e) => onConfigChange({ ...config, maxPlayers: Number(e.target.value) })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  {[2, 4, 6, 8].map((n) => (
                    <option key={n} value={n}>
                      {n}人
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.disastersEnabled}
                  onChange={(e) => onConfigChange({ ...config, disastersEnabled: e.target.checked })}
                  className="accent-amber-400 w-4 h-4"
                />
                <span>宇宙災害</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.itemsEnabled !== false}
                  onChange={(e) => onConfigChange({ ...config, itemsEnabled: e.target.checked })}
                  className="accent-emerald-400 w-4 h-4"
                />
                <span>補給物資</span>
              </label>
            </div>
          </div>

          <div className="md:col-span-5 flex flex-col justify-between gap-6 md:border-l md:border-slate-800 md:pl-8">
            <div>
              <h2 className="font-display font-bold text-base text-white mb-2">CPU対戦</h2>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                角の吸着通過や反動復帰、災害回避を行うCPUと今すぐ対戦できます。
              </p>
              <button
                type="button"
                onClick={onStartOffline}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>試合を開始</span>
              </button>
            </div>

            <div className="pt-5 border-t border-slate-800 space-y-3">
              <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-400" />
                <span>オンラインマルチプレイ</span>
              </h2>
              <button
                type="button"
                disabled={busy}
                onClick={handleCreate}
                className="w-full py-2.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                ルームを作成
              </button>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="ルームコード"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono uppercase text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleJoin}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sm font-medium text-white cursor-pointer disabled:opacity-50"
                >
                  参加
                </button>
              </div>
              {error && <p className="text-xs text-rose-400">{error}</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- オンラインロビー ---------------- */
export function LobbyScreen({
  room,
  localId,
  onToggleReady,
  onConfigPatch,
  onStartMatch,
  onLeave,
}: {
  room: RoomSnapshot;
  localId: string;
  onToggleReady: (ready: boolean) => void;
  onConfigPatch: (patch: Partial<MatchConfig>) => void;
  onStartMatch: () => void;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const isHost = room.hostId === localId;
  const me = room.members.find((m) => m.id === localId);

  const copyCode = () => {
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-30 bg-[#070b14]/92 flex items-center justify-center p-5 overflow-y-auto clean-scroll">
      <div className="w-full max-w-3xl bg-[#0c1220] border border-slate-800 rounded-xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <div className="text-xs text-slate-400">オンラインルーム</div>
            <div className="flex items-center gap-3 mt-0.5">
              <h1 className="font-mono font-bold text-3xl tracking-widest text-white">
                {room.code}
              </h1>
              <button
                type="button"
                onClick={copyCode}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'コピー済み' : 'コピー'}</span>
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onLeave}
            className="text-sm text-slate-400 hover:text-rose-300 cursor-pointer"
          >
            退出する
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 py-6">
          <div className="md:col-span-7 space-y-2">
            <div className="text-xs text-slate-400 mb-2">
              参加者（{room.members.length} / {room.config.maxPlayers}）
            </div>
            {room.members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-900/75 border border-slate-800"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                  <span className="font-medium text-sm text-white">{m.name}</span>
                  {m.isHost && <Crown className="w-3.5 h-3.5 text-amber-400" />}
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-slate-400">{WEAPONS_BY_ID[m.weaponId].japaneseName}</span>
                  <span className="font-mono text-slate-500 tabular-nums">{m.ping}ms</span>
                  <span className={m.ready ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                    {m.ready ? '準備完了' : '待機中'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="md:col-span-5 space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">マップ</label>
              <select
                disabled={!isHost}
                value={room.config.mapId}
                onChange={(e) => onConfigPatch({ mapId: e.target.value as MapId })}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-60"
              >
                {MAP_LIST.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}（{m.subtitle}）
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">ゲームモード</label>
              <select
                disabled={!isHost}
                value={room.config.mode}
                onChange={(e) => onConfigPatch({ mode: e.target.value as GameMode })}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-60"
              >
                <option value="quick">クイックバトル（5分）</option>
                <option value="survival">サバイバル（残機3）</option>
                <option value="free">フリーバトル</option>
                <option value="destruction_battle">破壊バトル</option>
                <option value="cosmic_chaos">コズミックカオス</option>
                <option value="meteor_survival">隕石サバイバル</option>
                <option value="meteor_ball">メテオボール</option>
                <option value="orbit_race">オービットレース</option>
              </select>
            </div>
            <label className="flex items-center justify-between text-xs text-slate-300">
              <span>空き枠にCPU補充</span>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={room.config.cpuFill}
                onChange={(e) => onConfigPatch({ cpuFill: e.target.checked })}
                className="accent-sky-400 w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-300">
              <span>宇宙災害イベント</span>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={room.config.disastersEnabled}
                onChange={(e) => onConfigPatch({ disastersEnabled: e.target.checked })}
                className="accent-amber-400 w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-300">
              <span>補給物資ドロップ</span>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={room.config.itemsEnabled !== false}
                onChange={(e) => onConfigPatch({ itemsEnabled: e.target.checked })}
                className="accent-emerald-400 w-4 h-4"
              />
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => onToggleReady(!(me?.ready ?? false))}
            className={`px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer ${
              me?.ready
                ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            {me?.ready ? '準備解除' : '準備完了'}
          </button>
          {isHost && (
            <button
              type="button"
              onClick={onStartMatch}
              className="px-6 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm cursor-pointer"
            >
              試合を開始
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- 一時停止メニュー ---------------- */
export function PauseOverlay({
  onResume,
  onSettings,
  onLeave,
}: {
  onResume: () => void;
  onSettings: () => void;
  onLeave: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 bg-slate-950/70 flex items-center justify-center p-5">
      <div className="w-full max-w-xs bg-[#0c1220] border border-slate-700 rounded-xl p-6 text-center space-y-3">
        <h2 className="font-display font-bold text-xl text-white mb-2">メニュー</h2>
        <button
          type="button"
          onClick={onResume}
          className="w-full py-2.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-sm cursor-pointer"
        >
          ゲームに戻る
        </button>
        <button
          type="button"
          onClick={onSettings}
          className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm cursor-pointer"
        >
          設定
        </button>
        <button
          type="button"
          onClick={onLeave}
          className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-rose-950/70 border border-slate-700 text-rose-300 text-sm cursor-pointer"
        >
          タイトルへ戻る
        </button>
      </div>
    </div>
  );
}

/* ---------------- 試合結果画面 ---------------- */
export function ResultsScreen({
  hud,
  newlyUnlocked,
  onRematch,
  onHome,
  onWatchReplay,
}: {
  hud: HudSnapshot;
  newlyUnlocked: WeaponId[];
  onRematch: () => void;
  onHome: () => void;
  onWatchReplay?: () => void;
}) {
  const rankMap = getPlayerRanks(hud.players, hud.mode);
  const sorted = [...hud.players].sort(
    (a, b) => (rankMap.get(a.id) ?? 99) - (rankMap.get(b.id) ?? 99)
  );
  const won = hud.winnerId === hud.localId;

  return (
    <div className="fixed inset-0 z-40 bg-[#070b14]/88 flex items-center justify-center p-5">
      <div className="w-full max-w-2xl bg-[#0c1220] border border-slate-700 rounded-xl p-6 sm:p-8">
        <div className="text-center pb-5 border-b border-slate-800">
          <div className={`text-xs font-semibold tracking-widest mb-1 ${won ? 'text-amber-400' : 'text-slate-400'}`}>
            {won ? '勝利' : '試合終了'}
          </div>
          <h1 className="font-display font-extrabold text-3xl text-white">
            勝者: {sorted[0]?.name ?? '—'}
          </h1>
        </div>

        {newlyUnlocked.length > 0 && (
          <div className="my-4 p-3.5 rounded-lg bg-amber-500/15 border border-amber-400/50 text-center text-sm text-amber-200">
            新しい武器を解放しました:{' '}
            <span className="font-display font-bold">
              {newlyUnlocked.map((id) => WEAPONS_BY_ID[id].japaneseName).join('、')}
            </span>
          </div>
        )}

        <table className="w-full text-sm my-5">
          <thead>
            <tr className="text-left text-xs text-slate-400 border-b border-slate-800">
              <th className="py-2 font-medium">順位</th>
              <th className="py-2 font-medium">プレイヤー</th>
              <th className="py-2 font-medium">武器</th>
              <th className="py-2 font-medium text-right">撃破</th>
              <th className="py-2 font-medium text-right">被撃破</th>
              <th className="py-2 font-medium text-right">与ダメ</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((p) => (
              <tr
                key={p.id}
                className={`border-b border-slate-800/70 ${
                  p.id === hud.localId ? 'text-white bg-slate-800/40' : 'text-slate-300'
                }`}
              >
                <td className="py-2 font-mono tabular-nums">{rankMap.get(p.id)}</td>
                <td className="py-2 font-medium">
                  <span style={{ color: p.color }}>{p.name}</span>
                </td>
                <td className="py-2 text-xs text-slate-400">
                  {WEAPONS_BY_ID[p.weaponId].japaneseName}
                </td>
                <td className="py-2 text-right font-mono tabular-nums">{p.kos}</td>
                <td className="py-2 text-right font-mono tabular-nums">{p.deaths}</td>
                <td className="py-2 text-right font-mono tabular-nums">{p.damageDealt}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          {onWatchReplay && (
            <button
              type="button"
              onClick={onWatchReplay}
              className="px-5 py-2.5 rounded-lg bg-violet-500/25 hover:bg-violet-500/35 border border-violet-400/60 text-violet-100 font-display font-bold text-sm cursor-pointer"
            >
              BEST MOMENT
            </button>
          )}
          <button
            type="button"
            onClick={onHome}
            className="px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm cursor-pointer"
          >
            タイトルへ戻る
          </button>
          <button
            type="button"
            onClick={onRematch}
            className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>もう一度対戦</span>
          </button>
        </div>
      </div>
    </div>
  );
}
