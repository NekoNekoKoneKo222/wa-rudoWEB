import { useState } from 'react';
import { X } from 'lucide-react';
import { DEFAULT_KEY_BINDINGS, KeyBindings, QualityTier, SettingsState } from '../shared/types';

interface SettingsModalProps {
  settings: SettingsState;
  onChange: (next: SettingsState) => void;
  onClose: () => void;
}

const QUALITY_LIST: QualityTier[] = [
  QualityTier.ULTRA,
  QualityTier.HIGH,
  QualityTier.MEDIUM,
  QualityTier.LOW,
  QualityTier.MINIMUM,
];

const KEY_LABELS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: 'left', label: '左移動' },
  { key: 'right', label: '右移動' },
  { key: 'jump', label: 'ジャンプ' },
  { key: 'down', label: 'しゃがみ / 急降下' },
  { key: 'dash', label: 'ダッシュ' },
  { key: 'heavy', label: '強攻撃' },
  { key: 'special', label: '特殊技' },
  { key: 'tech', label: '受け身' },
  { key: 'dive', label: 'インク潜伏' },
  { key: 'grab', label: 'ラグドール掴み / 投げ' },
  { key: 'rope', label: 'インクロープ' },
  { key: 'surf', label: 'インクサーフィン' },
];

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  const [listeningKey, setListeningKey] = useState<keyof KeyBindings | null>(null);

  const startRebind = (field: keyof KeyBindings) => {
    setListeningKey(field);
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      window.removeEventListener('keydown', onKey);
      onChange({
        ...settings,
        keyBindings: { ...settings.keyBindings, [field]: e.code },
      });
      setListeningKey(null);
    };
    window.addEventListener('keydown', onKey);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 safe-area-inset">
      <div className="bg-[#171C23] border border-white/15 rounded-2xl w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 shrink-0">
          <h2 className="font-display font-bold text-2xl text-white tracking-wide">SETTINGS</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-[#232B36] hover:bg-[#2F3947] text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-6 ipad-scroll flex-1">
          {/* Graphics Quality */}
          <section className="space-y-2.5">
            <div className="text-xs font-mono-tabular text-slate-400">画質設定（5段階・物理判定は不変）</div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {QUALITY_LIST.map(q => (
                <button
                  key={q}
                  onClick={() => onChange({ ...settings, quality: q })}
                  className={`py-2.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    settings.quality === q
                      ? 'bg-[#FF4D2A] border-[#FF4D2A] text-white'
                      : 'bg-[#0F1419] border-white/10 text-slate-300'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              iPadでラグを感じる場合は MEDIUM または LOW を推奨します。FPS低下時は見た目専用の粒子を自動削減します。
            </p>
          </section>

          {/* Audio */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-400">
              <span>サウンド音量</span>
              <span className="text-white">{settings.muted ? 'MUTE' : `${Math.round(settings.volume * 100)}%`}</span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) => onChange({ ...settings, volume: Number(e.target.value), muted: false })}
                className="flex-1"
              />
              <button
                onClick={() => onChange({ ...settings, muted: !settings.muted })}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  settings.muted ? 'bg-rose-600 text-white' : 'bg-[#232B36] text-slate-200'
                }`}
              >
                {settings.muted ? 'ミュート中' : 'ミュート'}
              </button>
            </div>
          </section>

          {/* iPad / Mobile Touch Controls */}
          <section className="space-y-3 pt-2 border-t border-white/10">
            <div className="text-xs font-mono-tabular text-slate-400">iPad / タッチ操作カスタマイズ</div>
            <div className="grid grid-cols-3 gap-2">
              {(['AUTO', 'ON', 'OFF'] as const).map(mode => (
                <button
                  key={mode}
                  onClick={() => onChange({ ...settings, touch: { ...settings.touch, enabled: mode } })}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    settings.touch.enabled === mode ? 'bg-[#0066FF] text-white' : 'bg-[#0F1419] text-slate-300 border border-white/10'
                  }`}
                >
                  {mode === 'AUTO' ? '自動検出' : mode === 'ON' ? '常に表示' : '非表示'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="space-y-1">
                <div className="flex justify-between text-slate-300 font-mono-tabular">
                  <span>ボタンサイズ</span>
                  <span>{Math.round(settings.touch.scale * 100)}%</span>
                </div>
                <input
                  type="range" min={0.7} max={1.35} step={0.05}
                  value={settings.touch.scale}
                  onChange={(e) => onChange({ ...settings, touch: { ...settings.touch, scale: Number(e.target.value) } })}
                  className="w-full"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-300 font-mono-tabular">
                  <span>UI透明度</span>
                  <span>{Math.round(settings.touch.opacity * 100)}%</span>
                </div>
                <input
                  type="range" min={0.25} max={1} step={0.05}
                  value={settings.touch.opacity}
                  onChange={(e) => onChange({ ...settings, touch: { ...settings.touch, opacity: Number(e.target.value) } })}
                  className="w-full"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-300 font-mono-tabular">
                  <span>上下位置</span>
                  <span>{settings.touch.offsetY}px</span>
                </div>
                <input
                  type="range" min={-40} max={50} step={2}
                  value={settings.touch.offsetY}
                  onChange={(e) => onChange({ ...settings, touch: { ...settings.touch, offsetY: Number(e.target.value) } })}
                  className="w-full"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-300 font-mono-tabular">
                  <span>左右間隔</span>
                  <span>{settings.touch.spreadX}px</span>
                </div>
                <input
                  type="range" min={-20} max={60} step={2}
                  value={settings.touch.spreadX}
                  onChange={(e) => onChange({ ...settings, touch: { ...settings.touch, spreadX: Number(e.target.value) } })}
                  className="w-full"
                />
              </label>
            </div>
          </section>

          {/* PC Key Bindings */}
          <section className="space-y-2.5 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between">
              <div className="text-xs font-mono-tabular text-slate-400">PCキー設定（クリックして変更）</div>
              <button
                onClick={() => onChange({ ...settings, keyBindings: { ...DEFAULT_KEY_BINDINGS } })}
                className="text-xs text-[#38BDF8] hover:underline cursor-pointer"
              >
                初期値に戻す
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {KEY_LABELS.map(item => (
                <button
                  key={item.key}
                  onClick={() => startRebind(item.key)}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                    listeningKey === item.key
                      ? 'bg-[#FF4D2A]/20 border-[#FF4D2A] text-white'
                      : 'bg-[#0F1419] border-white/10 text-slate-200'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono-tabular font-bold text-[#38BDF8]">
                    {listeningKey === item.key ? 'キー入力...' : settings.keyBindings[item.key]}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Debug Toggle */}
          <section className="pt-2 border-t border-white/10 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-white">開発者用デバッグ＆通信シミュレーター</div>
              <div className="text-[11px] text-slate-400">FPS・RTT・ジッター・剛体数・遅延注入テストを表示</div>
            </div>
            <button
              onClick={() => onChange({ ...settings, showDebug: !settings.showDebug })}
              className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                settings.showDebug ? 'bg-emerald-600 text-white' : 'bg-[#232B36] text-slate-300'
              }`}
            >
              {settings.showDebug ? 'ON' : 'OFF'}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
