import { ArrowLeft, Check } from 'lucide-react';
import { WeaponId, WEAPONS } from '../shared/types';

interface WeaponCatalogProps {
  selectedWeapon: WeaponId;
  onSelect: (w: WeaponId) => void;
  onBack: () => void;
}

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-14 text-slate-400 font-mono-tabular">{label}</span>
      <div className="flex-1 h-2 bg-[#0F1419] rounded-sm overflow-hidden">
        <div className="h-full rounded-sm transition-all duration-200" style={{ width: `${value * 10}%`, backgroundColor: color }} />
      </div>
      <span className="w-6 text-right font-mono-tabular text-slate-200">{value}</span>
    </div>
  );
}

export function WeaponCatalog({ selectedWeapon, onSelect, onBack }: WeaponCatalogProps) {
  return (
    <div className="fixed inset-0 z-30 bg-[#11151A] ipad-scroll safe-area-inset">
      <div className="max-w-6xl mx-auto px-5 py-6 md:px-8 md:py-10">
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div>
            <div className="text-xs font-mono-tabular text-slate-400 tracking-widest">LOADOUT ARSENAL</div>
            <h2 className="font-display font-bold text-3xl md:text-4xl text-white tracking-tight">WEAPONS · 全16種</h2>
          </div>
          <button
            onClick={onBack}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#1B222C] hover:bg-[#27313F] border border-white/15 rounded-lg text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            戻る
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-6 pb-12">
          {WEAPONS.map(w => {
            const active = w.id === selectedWeapon;
            return (
              <button
                key={w.id}
                onClick={() => onSelect(w.id)}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex flex-col gap-3 ${
                  active
                    ? 'bg-[#1F2937] border-[#FF4D2A]'
                    : 'bg-[#171C23] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display font-bold text-xl text-white leading-tight">{w.nameJa}</div>
                    <div className="text-xs text-slate-400 font-mono-tabular">{w.name} · {w.role}</div>
                  </div>
                  {active && <Check className="w-5 h-5 text-[#FF4D2A] shrink-0" />}
                </div>

                <div className="space-y-1.5 py-2 border-y border-white/8">
                  <StatBar label="ATK" value={w.atk} color="#FF4D2A" />
                  <StatBar label="PAINT" value={w.paint} color="#0066FF" />
                  <StatBar label="MOB" value={w.mob} color="#10B981" />
                  <StatBar label="COMBO" value={w.combo} color="#F59E0B" />
                </div>

                <p className="text-xs text-slate-300 leading-relaxed flex-1">{w.description}</p>

                <div className="pt-1 text-[11px] font-mono-tabular text-slate-400">
                  <div>特殊技 [Q]: <span className="text-slate-200">{w.specialName}</span></div>
                  <div className="mt-0.5">
                    射撃消費 {w.shootInkCost} · 強攻撃 {w.heavyDamage} DMG · CD {w.specialCooldown}s
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
