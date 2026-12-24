import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { INK_TYPES } from '../shared/types';
import { GIMMICK_GUIDE, INK_REACTIONS, SPECIAL_COMBOS } from '../shared/v11config';

interface GuideModalProps {
  onBack: () => void;
}

type GuideTab = 'controls' | 'reactions' | 'gimmicks' | 'combos';

const TABS: Array<{ id: GuideTab; label: string }> = [
  { id: 'controls', label: '操作チュートリアル' },
  { id: 'reactions', label: '混合反応8種' },
  { id: 'gimmicks', label: '物理ギミック8種' },
  { id: 'combos', label: '特殊コンボ10種' },
];

export function GuideModal({ onBack }: GuideModalProps) {
  const [tab, setTab] = useState<GuideTab>('controls');

  return (
    <div className="fixed inset-0 z-30 bg-[#11151A] ipad-scroll safe-area-inset">
      <div className="max-w-6xl mx-auto px-5 py-6 md:px-8 md:py-10">
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div>
            <div className="text-xs font-mono-tabular text-[#FF8566] tracking-widest">
              v1.1 PHYSICS UNLEASHED
            </div>
            <h2 className="font-display font-bold text-3xl md:text-4xl text-white tracking-tight">
              PLAY GUIDE · 図鑑
            </h2>
          </div>
          <button
            onClick={onBack}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#1B222C] hover:bg-[#27313F] border border-white/15 rounded-lg text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            戻る
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-2 mt-5">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-lg text-xs md:text-sm font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#FF4D2A] border-[#FF4D2A] text-white'
                  : 'bg-[#171C23] border-white/12 text-slate-300 hover:border-white/30'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-6 pb-14">
          {tab === 'controls' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 rounded-xl bg-[#171C23] border border-white/10 space-y-3">
                <div className="font-display font-bold text-xl text-white">インクロープ・振り子移動</div>
                <div className="font-mono-tabular text-xs text-[#38BDF8]">
                  PC: [G] 射出・解除 / [W・S] 巻取・伸長 / [A・D] 振り子加速 / [SPACE] 跳躍解除
                </div>
                <div className="font-mono-tabular text-xs text-slate-300">
                  iPad: [ROPE] 射出・解除 / [REEL+] 巻取 / [REEL-] 伸長
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  壁・天井・動く足場・ラグドール中の敵に接続できます。ロープが張った瞬間だけ物理的な拘束力が発生し、高速スイングからの体当たりや攻撃で「SWING BREAKER」が発動します。
                </p>
              </div>

              <div className="p-5 rounded-xl bg-[#171C23] border border-white/10 space-y-3">
                <div className="font-display font-bold text-xl text-white">インクサーフィン</div>
                <div className="font-mono-tabular text-xs text-[#10B981]">
                  PC: [C] 長押し / iPad: [SURF] 長押し
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  自チームのインク上を高速滑走します（最大 12m/s）。傾斜・流れ方向への加速や 1.1x の空中ジャンプに対応し、敵インク上ではブロックされます。インクを少しずつ消費します。
                </p>
              </div>

              <div className="p-5 rounded-xl bg-[#171C23] border border-white/10 space-y-3">
                <div className="font-display font-bold text-xl text-white">ラグドール掴み・投げ</div>
                <div className="font-mono-tabular text-xs text-[#F59E0B]">
                  PC: [T] 掴み / [左クリック] 投擲 / [右クリック] 叩きつけ
                </div>
                <div className="font-mono-tabular text-xs text-slate-300">
                  iPad: [GRAB] 掴み → [THROW] 投擲 / 掴まれた側は [受身] で脱出
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  ダウン（RAGDOLL）中の敵を近距離（約1.5m）で掴めます。最大1.5秒保持でき、保持中は移動低下・武器ロック状態になります。再掴み耐性と5秒クールダウンで無限拘束を防ぎます。
                </p>
              </div>

              <div className="p-5 rounded-xl bg-[#171C23] border border-white/10 space-y-3">
                <div className="font-display font-bold text-xl text-white">コンボブレイク &amp; 基本操作</div>
                <div className="font-mono-tabular text-xs text-[#C084FC]">
                  PC: [WASD] 移動 / [左] 射撃・近接 / [E] 強 / [Q] 特殊 / [R] 受身 / [SHIFT] ダッシュ
                </div>
                <div className="font-mono-tabular text-xs text-slate-300">
                  iPad: 左スティック移動・右スティック360°照準＋自動射撃
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  5ヒット連続・コンボダメージ45以上・硬直1.5秒以上で自動的に「COMBO BREAK!」が発動し、1.45秒の無敵バリアで永久コンボ・弾ハメを防止します。
                </p>
              </div>
            </div>
          )}

          {tab === 'reactions' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {INK_REACTIONS.map(r => {
                const inkA = INK_TYPES[r.pair[0]];
                const inkB = INK_TYPES[r.pair[1]];
                return (
                  <div
                    key={r.id}
                    className="p-4 rounded-xl bg-[#171C23] border border-white/10 flex flex-col gap-2.5"
                  >
                    <div className="h-1.5 w-full rounded-sm" style={{ backgroundColor: r.color }} />
                    <div>
                      <div className="font-display font-bold text-lg text-white leading-tight">{r.nameJa}</div>
                      <div className="font-mono-tabular text-[10px] text-slate-400">{r.name}</div>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold">
                      <span
                        className="px-2 py-0.5 rounded bg-[#0F1419] border border-white/10"
                        style={{ color: inkA.badgeColor }}
                      >
                        {inkA.accentSymbol} {inkA.nameJa}
                      </span>
                      <span className="text-slate-500">+</span>
                      <span
                        className="px-2 py-0.5 rounded bg-[#0F1419] border border-white/10"
                        style={{ color: inkB.badgeColor }}
                      >
                        {inkB.accentSymbol} {inkB.nameJa}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed flex-1">{r.effect}</p>
                    <div className="text-[10px] font-mono-tabular text-slate-400">
                      半径 {r.radius}px · 持続 {r.durationSec}s
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'gimmicks' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {GIMMICK_GUIDE.map(g => (
                <div
                  key={g.name}
                  className="p-4 rounded-xl bg-[#171C23] border border-white/10 space-y-2"
                >
                  <div className="font-mono-tabular text-[10px] text-[#38BDF8] tracking-wider">{g.name}</div>
                  <div className="font-display font-bold text-xl text-white leading-tight">{g.nameJa}</div>
                  <p className="text-xs text-slate-300 leading-relaxed">{g.desc}</p>
                </div>
              ))}
            </div>
          )}

          {tab === 'combos' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {SPECIAL_COMBOS.map(c => (
                <div
                  key={c.id}
                  className="p-4 rounded-xl bg-[#171C23] border border-white/10 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-display font-bold text-lg text-[#FEF08A]">{c.name}</span>
                      <span className="text-xs font-bold text-white">{c.nameJa}</span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">{c.condition}</p>
                  </div>
                  <div className="text-right font-mono-tabular shrink-0">
                    <div className="text-sm font-bold text-[#FF8566]">+{c.bonusScore} PT</div>
                    <div className="text-[11px] text-[#38BDF8]">+{c.inkBurst} INK</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
