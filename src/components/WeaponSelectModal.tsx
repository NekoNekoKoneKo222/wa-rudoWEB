import { X, Check } from 'lucide-react';
import { ElementId, WeaponId } from '../../shared/types';
import { WEAPON_LIST, WEAPONS } from '../../shared/weapons';
import { ELEMENT_LIST, ELEMENTS } from '../../shared/elements';
import { WeaponIcon } from './WeaponIcon';

interface WeaponSelectModalProps {
  selectedWeapon: WeaponId;
  selectedElements: [ElementId, ElementId];
  onSelectWeapon: (id: WeaponId) => void;
  onSelectElements: (els: [ElementId, ElementId]) => void;
  onClose: () => void;
}

export function WeaponSelectModal({
  selectedWeapon,
  selectedElements,
  onSelectWeapon,
  onSelectElements,
  onClose,
}: WeaponSelectModalProps) {
  const current = WEAPONS[selectedWeapon];

  const toggleElement = (elId: ElementId) => {
    if (selectedElements.includes(elId)) return;
    onSelectElements([selectedElements[1], elId]);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#091812]/78 p-3 sm:p-6">
      <div className="chalk-surface flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-sm">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#F2F0E6]/25 px-5 py-3.5">
          <div>
            <h2 className="text-2xl font-bold tracking-wide text-[#F7D560]" style={{ fontFamily: 'var(--font-display)' }}>
              WEAPONS & ELEMENTS
            </h2>
            <p className="text-xs text-[#F2F0E6]/70">武器1種類とチョーク属性2種類を選択</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="chalk-btn flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm"
            aria-label="閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="chalk-scroll grid flex-1 gap-5 overflow-y-auto p-4 sm:p-5 lg:grid-cols-[1.45fr_1fr]">
          {/* Weapon Cards Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {WEAPON_LIST.map((w) => {
              const active = w.id === selectedWeapon;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onSelectWeapon(w.id)}
                  className={`flex cursor-pointer flex-col items-start rounded-sm border-2 p-2.5 text-left transition-colors ${
                    active
                      ? 'border-[#F7D560] bg-[#F7D560]/16'
                      : 'border-[#F2F0E6]/25 bg-[#122A20]/65 hover:border-[#F2F0E6]/65'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <WeaponIcon id={w.id} className="h-11 w-11 shrink-0" />
                    <span className="text-[11px] font-mono tabular-nums text-[#F2F0E6]/65">
                      {w.role === 'melee' ? '近接' : w.role === 'ranged' ? '遠距離' : '特殊'}
                    </span>
                  </div>
                  <div className="mt-1.5 w-full truncate text-sm font-semibold text-[#F2F0E6]">{w.name}</div>
                  <div className="mt-0.5 text-[11px] text-[#F2F0E6]/65 tabular-nums font-mono">
                    DMG {w.damage} · CT {w.skillCooldown}s
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Preview + Element Picker */}
          <div className="flex flex-col gap-4">
            <div className="rounded-sm border border-[#F2F0E6]/30 bg-[#10251C]/70 p-4">
              <div className="flex items-center gap-4">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-sm border border-[#F2F0E6]/25 bg-[#1A382B]">
                  <WeaponIcon id={current.id} className="h-16 w-16" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-[#F2F0E6]/65" style={{ fontFamily: 'var(--font-display)' }}>
                    {current.englishName}
                  </div>
                  <h3 className="text-xl font-bold text-[#F2F0E6]">{current.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#F2F0E6]/80">{current.desc}</p>
                </div>
              </div>

              {/* Stat Bars */}
              <div className="mt-4 space-y-2 text-xs">
                <StatRow label="威力" value={current.stats.damage} color="#EF6F6C" />
                <StatRow label="射程" value={current.stats.range} color="#72CCF0" />
                <StatRow label="速度" value={current.stats.speed} color="#88DE9D" />
              </div>

              {/* Skill box */}
              <div className="mt-4 border-t border-[#F2F0E6]/20 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#F7D560]">スキル: {current.skillName}</span>
                  <span className="font-mono tabular-nums text-[#F2F0E6]/75">CT {current.skillCooldown}秒</span>
                </div>
                <p className="mt-1 text-xs text-[#F2F0E6]/80">{current.skillDesc}</p>
              </div>
            </div>

            {/* Element Selector (6 colors, pick 2) */}
            <div className="rounded-sm border border-[#F2F0E6]/30 bg-[#10251C]/70 p-4">
              <div className="flex items-baseline justify-between">
                <h4 className="text-sm font-semibold text-[#F2F0E6]">チョーク属性（2つ選択）</h4>
                <span className="text-xs text-[#F2F0E6]/70">
                  {ELEMENTS[selectedElements[0]].name} / {ELEMENTS[selectedElements[1]].name}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                {ELEMENT_LIST.map((el) => {
                  const slotIdx = selectedElements.indexOf(el.id);
                  const active = slotIdx !== -1;
                  return (
                    <button
                      key={el.id}
                      type="button"
                      onClick={() => toggleElement(el.id)}
                      className={`flex cursor-pointer flex-col items-start rounded-sm border p-2 text-left transition-colors ${
                        active ? 'border-[#F7D560] bg-[#1F4234]' : 'border-[#F2F0E6]/20 bg-[#122A20]/50 hover:border-[#F2F0E6]/50'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="text-xs font-semibold" style={{ color: el.color }}>
                          {el.name}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-[#F2F0E6]/70">
                          {active ? (
                            <span className="inline-flex items-center gap-0.5 text-[#F7D560]">
                              <Check className="h-3 w-3" /> {slotIdx + 1}
                            </span>
                          ) : (
                            `${el.cooldown}s`
                          )}
                        </span>
                      </div>
                      <span className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[#F2F0E6]/70">{el.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-[#F2F0E6]/25 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="chalk-btn-primary cursor-pointer rounded-sm px-6 py-2 text-sm font-semibold"
          >
            決定して戻る
          </button>
        </div>
      </div>
    </div>
  );
}

function StatRow({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-8 text-[#F2F0E6]/75">{label}</span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-[2px] bg-[#0B1C15]">
        <div className="h-full transition-all duration-200" style={{ width: `${value}%`, backgroundColor: color }} />
      </div>
      <span className="w-8 text-right font-mono tabular-nums text-[#F2F0E6]/85">{value}</span>
    </div>
  );
}
