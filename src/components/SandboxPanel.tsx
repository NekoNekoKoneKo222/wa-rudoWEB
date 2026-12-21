import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  StepForward,
  Trash2,
  Zap,
} from 'lucide-react';
import { DEVICE_LIST } from '../game/devices';
import { SandboxSpawnKind } from '../game/engine';
import { MATERIAL_LIST } from '../game/materials';
import { DISASTER_KINDS, DISASTER_LABELS } from '../game/sim';
import { SUPPLY_ITEM_LIST } from '../game/supplyItems';
import {
  AsteroidMaterial,
  AsteroidState,
  DeviceType,
  DisasterKind,
  SandboxTool,
  SupplyItemType,
  WeaponId,
} from '../game/types';
import { WEAPON_LIST } from '../game/weapons';

interface SandboxPanelProps {
  activeTool: SandboxTool;
  onToolChange: (tool: SandboxTool) => void;
  selectedAsteroid: AsteroidState | null;
  paused: boolean;
  timeScale: number;
  oobEnabled: boolean;
  invincible: boolean;
  noCooldown: boolean;
  onSpawn: (kind: SandboxSpawnKind, itemType?: SupplyItemType) => void;
  onEditAsteroid: (
    id: string,
    patch: Partial<
      Pick<
        AsteroidState,
        | 'mass'
        | 'hp'
        | 'maxHp'
        | 'friction'
        | 'restitution'
        | 'omega'
        | 'vx'
        | 'vy'
        | 'material'
        | 'breakable'
        | 'attachable'
        | 'frozen'
      >
    > & { radius?: number }
  ) => void;
  onSetPaused: (paused: boolean) => void;
  onStepOnce: () => void;
  onSetTimeScale: (scale: number) => void;
  onToggleOob: (enabled: boolean) => void;
  onTriggerDisaster: (kind: DisasterKind) => void;
  onPlayerAction: (
    action: 'invincible' | 'noCooldown' | 'setHp' | 'respawn' | 'removeCpu' | 'clearItems',
    value?: number | boolean
  ) => void;
  onSelectWeapon: (weaponId: WeaponId) => void;
  onSaveCustomMap: (name: string) => { ok: boolean; msg: string };
  deviceType: DeviceType;
  onDeviceTypeChange: (type: DeviceType) => void;
  infiniteFuel: boolean;
  infiniteEnergy: boolean;
  deviceInvincible: boolean;
  onSetDeviceFlags: (patch: {
    infiniteFuel?: boolean;
    infiniteEnergy?: boolean;
    deviceInvincible?: boolean;
  }) => void;
  onGiveDeviceCapsule: (type: DeviceType) => void;
}

const TOOLS: Array<{ id: SandboxTool; label: string }> = [
  { id: 'select', label: '選択' },
  { id: 'move', label: '移動' },
  { id: 'rotate', label: '回転' },
  { id: 'scale', label: '拡大縮小' },
  { id: 'push', label: '押す' },
  { id: 'spin', label: 'スピン' },
  { id: 'delete', label: '削除' },
  { id: 'duplicate', label: '複製' },
  { id: 'freeze', label: '固定' },
  { id: 'destroy', label: '破壊' },
  { id: 'orbit', label: '公転接続' },
];

const SPAWN_BUTTONS: Array<{ kind: SandboxSpawnKind; label: string; color: string }> = [
  { kind: 'rock', label: '岩惑星', color: '#94A3B8' },
  { kind: 'iron', label: '鉄惑星', color: '#CBD5E1' },
  { kind: 'ice', label: '氷惑星', color: '#7DD3FC' },
  { kind: 'crystal', label: '水晶岩', color: '#C4B5FD' },
  { kind: 'uranium', label: 'ウラン岩', color: '#84CC16' },
  { kind: 'antigravity', label: '反重力岩', color: '#22D3EE' },
  { kind: 'dark_matter', label: '暗黒物質', color: '#A855F7' },
  { kind: 'hollow', label: '空洞惑星', color: '#D6D3D1' },
  { kind: 'blackhole', label: 'BH', color: '#C084FC' },
  { kind: 'whitehole', label: 'WH', color: '#BAE6FD' },
  { kind: 'wormhole', label: 'ワームホール', color: '#F472B6' },
  { kind: 'star', label: '恒星', color: '#FDE047' },
  { kind: 'cpu', label: 'CPU追加', color: '#FB923C' },
  { kind: 'dummy', label: 'ダミー', color: '#34D399' },
];

export const SandboxPanel: React.FC<SandboxPanelProps> = ({
  activeTool,
  onToolChange,
  selectedAsteroid,
  paused,
  timeScale,
  oobEnabled,
  invincible,
  noCooldown,
  onSpawn,
  onEditAsteroid,
  onSetPaused,
  onStepOnce,
  onSetTimeScale,
  onToggleOob,
  onTriggerDisaster,
  onPlayerAction,
  onSelectWeapon,
  onSaveCustomMap,
  deviceType,
  onDeviceTypeChange,
  infiniteFuel,
  infiniteEnergy,
  deviceInvincible,
  onSetDeviceFlags,
  onGiveDeviceCapsule,
}) => {
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<'tools' | 'spawn' | 'devices' | 'edit' | 'world'>('tools');
  const [mapName, setMapName] = useState('MY SANDBOX');
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [itemPick, setItemPick] = useState<SupplyItemType>('medkit');
  const [disasterPick, setDisasterPick] = useState<DisasterKind>('meteor_shower');

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="pointer-events-auto fixed right-3 top-20 z-30 flex items-center gap-1 rounded-xl border border-amber-400/40 bg-slate-950/90 px-3 py-2 text-xs font-bold text-amber-300 shadow-lg backdrop-blur-md"
      >
        <ChevronLeft className="h-4 w-4" />
        SANDBOX
      </button>
    );
  }

  return (
    <div className="pointer-events-auto fixed right-3 top-16 z-30 flex max-h-[calc(100vh-5.5rem)] w-72 flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/88 text-slate-100 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-black tracking-wider text-amber-300">
          <Sparkles className="h-3.5 w-3.5" />
          SANDBOX
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSetPaused(!paused)}
            className="rounded-lg bg-white/10 p-1.5 text-xs hover:bg-white/20"
            title={paused ? '再生' : '一時停止'}
          >
            {paused ? <Play className="h-3.5 w-3.5 text-emerald-300" /> : <Pause className="h-3.5 w-3.5 text-amber-300" />}
          </button>
          <button
            type="button"
            onClick={onStepOnce}
            className="rounded-lg bg-white/10 p-1.5 text-xs hover:bg-white/20"
            title="1フレーム進行"
          >
            <StepForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg bg-white/10 p-1.5 text-xs hover:bg-white/20"
            title="折りたたむ"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-5 border-b border-white/10 text-[10px] font-bold">
        {([
          ['tools', 'ツール'],
          ['spawn', '生成'],
          ['devices', '設備'],
          ['edit', '編集'],
          ['world', '環境'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`py-2 transition ${
              tab === id
                ? 'border-b-2 border-amber-400 bg-amber-400/10 text-amber-200'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {/* Time speed */}
        <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5">
          <span className="text-[10px] font-bold text-slate-400">速度 {timeScale.toFixed(2)}x</span>
          <div className="flex gap-1">
            {[0.25, 0.5, 1, 2].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSetTimeScale(s)}
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  Math.abs(timeScale - s) < 0.01 ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-300'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>

        {tab === 'tools' && (
          <div className="space-y-2">
            <div className="text-[10px] font-bold text-slate-400">編集ツール (キャンバスをクリック)</div>
            <div className="grid grid-cols-3 gap-1.5">
              {TOOLS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onToolChange(t.id)}
                  className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition ${
                    activeTool === t.id
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <p className="text-[10px] leading-relaxed text-slate-400">
              「公転接続」は1回目に親天体、2回目に衛星をクリックします。
            </p>
          </div>
        )}

        {tab === 'spawn' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              {SPAWN_BUTTONS.map((b) => (
                <button
                  key={b.kind}
                  type="button"
                  onClick={() => onSpawn(b.kind)}
                  className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-left text-[11px] font-bold hover:bg-white/15"
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: b.color }} />
                  {b.label}
                </button>
              ))}
            </div>
            <div className="space-y-1.5 rounded-lg border border-white/10 bg-white/5 p-2">
              <div className="text-[10px] font-bold text-slate-400">補給物資スポーン</div>
              <div className="flex gap-1.5">
                <select
                  value={itemPick}
                  onChange={(e) => setItemPick(e.target.value as SupplyItemType)}
                  className="min-w-0 flex-1 rounded bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                >
                  {SUPPLY_ITEM_LIST.map((it) => (
                    <option key={it.type} value={it.type}>
                      {it.japaneseName}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onSpawn('item', itemPick)}
                  className="rounded bg-emerald-500/80 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                >
                  配置
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'devices' && (
          <div className="space-y-2.5">
            <div className="text-[10px] font-bold text-slate-400">設備ツール (小惑星・設備をクリック)</div>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                ['device_place', '設備設置'],
                ['device_delete', '削除'],
                ['device_rotate', '回転'],
                ['device_duplicate', '複製'],
                ['device_toggle', '稼働切替'],
              ] as Array<[SandboxTool, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onToolChange(id)}
                  className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold transition ${
                    activeTool === id
                      ? 'border-cyan-400 bg-cyan-400/20 text-cyan-100'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="text-[10px] font-bold text-slate-400">設置する設備を選択</div>
            <div className="grid grid-cols-2 gap-1.5">
              {DEVICE_LIST.map((d) => (
                <button
                  key={d.type}
                  type="button"
                  onClick={() => {
                    onDeviceTypeChange(d.type);
                    onToolChange('device_place');
                  }}
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[10px] font-bold transition ${
                    deviceType === d.type
                      ? 'border-amber-400 bg-amber-400/20 text-amber-100'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: d.color }}
                  />
                  <span className="truncate">{d.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onGiveDeviceCapsule(deviceType)}
              className="w-full rounded-lg bg-cyan-500/80 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-cyan-400"
            >
              選択設備のカプセルを手持ちに追加
            </button>

            <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px] font-bold">
              <ToggleChip
                active={infiniteFuel}
                label="燃料無限"
                onClick={() => onSetDeviceFlags({ infiniteFuel: !infiniteFuel })}
              />
              <ToggleChip
                active={infiniteEnergy}
                label="電力無限"
                onClick={() => onSetDeviceFlags({ infiniteEnergy: !infiniteEnergy })}
              />
              <ToggleChip
                active={deviceInvincible}
                label="設備無敵"
                onClick={() => onSetDeviceFlags({ deviceInvincible: !deviceInvincible })}
              />
            </div>
            <p className="text-[10px] leading-relaxed text-slate-400">
              「設備設置」を選んで小惑星をクリックすると表面へ吸着配置します。
            </p>
          </div>
        )}

        {tab === 'edit' && (
          <div className="space-y-2.5">
            {!selectedAsteroid ? (
              <div className="rounded-lg border border-dashed border-white/15 p-4 text-center text-[11px] text-slate-400">
                天体をクリックして選択するとプロパティを編集できます。
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-[11px] font-bold text-amber-300">
                  <span>{selectedAsteroid.id}</span>
                  <span>r={Math.round(selectedAsteroid.radius)}</span>
                </div>
                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-400">材質</span>
                  <select
                    value={selectedAsteroid.material ?? 'rock'}
                    onChange={(e) =>
                      onEditAsteroid(selectedAsteroid.id, { material: e.target.value as AsteroidMaterial })
                    }
                    className="w-full rounded bg-slate-900 px-2 py-1 text-[11px]"
                  >
                    {MATERIAL_LIST.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.japaneseName}
                      </option>
                    ))}
                  </select>
                </label>
                <NumSlider
                  label="サイズ"
                  min={24}
                  max={300}
                  step={2}
                  value={Math.round(selectedAsteroid.radius)}
                  onChange={(v) => onEditAsteroid(selectedAsteroid.id, { radius: v })}
                />
                <NumSlider
                  label="質量"
                  min={1}
                  max={250}
                  step={1}
                  value={Math.round(selectedAsteroid.mass ?? 10)}
                  onChange={(v) => onEditAsteroid(selectedAsteroid.id, { mass: v })}
                />
                <NumSlider
                  label="HP"
                  min={20}
                  max={3000}
                  step={10}
                  value={Math.round(selectedAsteroid.maxHp)}
                  onChange={(v) => onEditAsteroid(selectedAsteroid.id, { maxHp: v, hp: v })}
                />
                <NumSlider
                  label="回転速度"
                  min={-4}
                  max={4}
                  step={0.1}
                  value={Number(selectedAsteroid.omega.toFixed(1))}
                  onChange={(v) => onEditAsteroid(selectedAsteroid.id, { omega: v })}
                />
                <NumSlider
                  label="反発係数"
                  min={0}
                  max={1.4}
                  step={0.05}
                  value={Number((selectedAsteroid.restitution ?? 0.35).toFixed(2))}
                  onChange={(v) => onEditAsteroid(selectedAsteroid.id, { restitution: v })}
                />
                <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px] font-bold">
                  <ToggleChip
                    active={selectedAsteroid.breakable !== false}
                    label="破壊可"
                    onClick={() =>
                      onEditAsteroid(selectedAsteroid.id, { breakable: selectedAsteroid.breakable === false })
                    }
                  />
                  <ToggleChip
                    active={selectedAsteroid.attachable !== false}
                    label="吸着可"
                    onClick={() =>
                      onEditAsteroid(selectedAsteroid.id, { attachable: selectedAsteroid.attachable === false })
                    }
                  />
                  <ToggleChip
                    active={Boolean(selectedAsteroid.frozen)}
                    label="固定"
                    onClick={() => onEditAsteroid(selectedAsteroid.id, { frozen: !selectedAsteroid.frozen })}
                  />
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'world' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
              <ToggleChip
                active={invincible}
                label="無敵"
                onClick={() => onPlayerAction('invincible', !invincible)}
              />
              <ToggleChip
                active={noCooldown}
                label="CDゼロ"
                onClick={() => onPlayerAction('noCooldown', !noCooldown)}
              />
              <ToggleChip
                active={oobEnabled}
                label="場外あり"
                onClick={() => onToggleOob(!oobEnabled)}
              />
            </div>

            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400">武器切替</span>
              <select
                defaultValue="rocket"
                onChange={(e) => onSelectWeapon(e.target.value as WeaponId)}
                className="w-full rounded bg-slate-900 px-2 py-1 text-[11px]"
              >
                {WEAPON_LIST.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => onPlayerAction('respawn')}
                className="flex items-center justify-center gap-1 rounded-lg bg-white/10 py-1.5 hover:bg-white/20"
              >
                <RotateCcw className="h-3 w-3" />
                再配置/全回復
              </button>
              <button
                type="button"
                onClick={() => onPlayerAction('removeCpu')}
                className="flex items-center justify-center gap-1 rounded-lg bg-white/10 py-1.5 hover:bg-white/20"
              >
                <Trash2 className="h-3 w-3" />
                CPU 1体削除
              </button>
            </div>

            <div className="space-y-1.5 rounded-lg border border-white/10 bg-white/5 p-2">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                <Zap className="h-3 w-3 text-amber-300" />
                宇宙災害を発動
              </div>
              <div className="flex gap-1.5">
                <select
                  value={disasterPick}
                  onChange={(e) => setDisasterPick(e.target.value as DisasterKind)}
                  className="min-w-0 flex-1 rounded bg-slate-900 px-2 py-1 text-[11px]"
                >
                  {DISASTER_KINDS.map((dk) => (
                    <option key={dk} value={dk}>
                      {DISASTER_LABELS[dk]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onTriggerDisaster(disasterPick)}
                  className="rounded bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950"
                >
                  発動
                </button>
              </div>
            </div>

            <div className="space-y-1.5 rounded-lg border border-sky-400/20 bg-sky-500/5 p-2">
              <div className="text-[10px] font-bold text-sky-300">カスタムマップとして保存</div>
              <input
                type="text"
                value={mapName}
                onChange={(e) => setMapName(e.target.value)}
                maxLength={40}
                className="w-full rounded bg-slate-900 px-2 py-1 text-[11px] text-white outline-none ring-1 ring-white/10 focus:ring-sky-400"
                placeholder="マップ名"
              />
              <button
                type="button"
                onClick={() => {
                  const res = onSaveCustomMap(mapName);
                  setSaveMsg(res.msg);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-500 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-400"
              >
                <Save className="h-3.5 w-3.5" />
                保存
              </button>
              {saveMsg && <div className="text-[10px] text-emerald-300">{saveMsg}</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const NumSlider: React.FC<{
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}> = ({ label, min, max, step, value, onChange }) => (
  <label className="block space-y-0.5">
    <div className="flex justify-between text-[10px]">
      <span className="text-slate-400">{label}</span>
      <span className="font-mono font-bold text-slate-200">{value}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="h-1.5 w-full accent-amber-400"
    />
  </label>
);

const ToggleChip: React.FC<{ active: boolean; label: string; onClick: () => void }> = ({
  active,
  label,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`rounded-lg border py-1.5 transition ${
      active
        ? 'border-sky-400 bg-sky-400/20 text-sky-200'
        : 'border-white/10 bg-white/5 text-slate-400'
    }`}
  >
    {label}
  </button>
);
