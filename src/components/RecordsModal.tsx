import { X, Trash2, Trophy } from 'lucide-react';
import { CareerRecords, MODE_INFO, WeaponId } from '../../shared/types';
import { WEAPONS } from '../../shared/weapons';
import { MAPS } from '../../shared/maps';

interface RecordsModalProps {
  records: CareerRecords;
  onReset: () => void;
  onClose: () => void;
}

export function RecordsModal({ records, onReset, onClose }: RecordsModalProps) {
  const winRate = records.matches > 0 ? Math.round((records.wins / records.matches) * 100) : 0;
  const kd =
    records.totalDeaths > 0
      ? (records.totalKos / records.totalDeaths).toFixed(2)
      : records.totalKos.toFixed(2);

  let favWeapon: WeaponId | null = null;
  let favCount = 0;
  for (const [wid, cnt] of Object.entries(records.weaponCounts)) {
    if ((cnt ?? 0) > favCount && wid in WEAPONS) {
      favCount = cnt ?? 0;
      favWeapon = wid as WeaponId;
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#091812]/80 p-4">
      <div className="chalk-surface flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-sm">
        <div className="flex items-center justify-between border-b border-[#F2F0E6]/25 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-[#F7D560]" />
            <div>
              <h2 className="text-2xl font-bold leading-none text-[#F7D560]" style={{ fontFamily: 'var(--font-display)' }}>
                RECORDS
              </h2>
              <p className="mt-0.5 text-xs text-[#F2F0E6]/70">通算戦績と最近の対戦履歴（ブラウザ保存）</p>
            </div>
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

        <div className="chalk-scroll flex-1 space-y-5 overflow-y-auto p-5">
          {/* Summary Stats Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCell label="試合数" value={String(records.matches)} sub={`勝利 ${records.wins}`} accent="#F7D560" />
            <StatCell label="勝率" value={`${winRate}%`} sub={`K/D ${kd}`} accent="#88DE9D" />
            <StatCell label="通算KO" value={String(records.totalKos)} sub={`デス ${records.totalDeaths}`} accent="#EF6F6C" />
            <StatCell label="描画生成" value={String(records.totalDrawn)} sub={`破壊 ${records.totalDestroyed}`} accent="#72CCF0" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#F2F0E6]/20 py-2.5 text-xs text-[#F2F0E6]/80">
            <div>
              よく使う武器：
              <span className="ml-1 font-semibold text-[#F2F0E6]">
                {favWeapon ? `${WEAPONS[favWeapon].name}（${favCount}回）` : 'まだ記録がありません'}
              </span>
            </div>
            <div className="font-mono tabular-nums">通算ダメージ: {records.totalDamage.toLocaleString()}</div>
          </div>

          {/* Match History */}
          <div>
            <h3 className="mb-2 text-sm font-semibold text-[#F2F0E6]">最近の試合（最大20件）</h3>
            {records.history.length === 0 ? (
              <div className="rounded-sm border border-[#F2F0E6]/20 bg-[#10251C]/60 py-10 text-center text-xs text-[#F2F0E6]/65">
                まだ対戦履歴がありません。CPU戦またはオンライン対戦を遊ぶとここに記録されます。
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F2F0E6]/25 text-[#F2F0E6]/65">
                      <th className="py-2 pr-2 font-medium">結果</th>
                      <th className="px-2 py-2 font-medium">ルール / マップ</th>
                      <th className="px-2 py-2 font-medium">武器</th>
                      <th className="px-2 py-2 text-right font-medium">KO / D</th>
                      <th className="px-2 py-2 text-right font-medium">描画</th>
                      <th className="pl-2 py-2 text-right font-medium">区分</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.history.map((h) => (
                      <tr key={h.id} className="border-b border-[#F2F0E6]/10">
                        <td className={`py-2 pr-2 font-bold ${h.won ? 'text-[#F7D560]' : 'text-[#F2F0E6]/60'}`}>
                          {h.won ? 'WIN' : 'PLAY'}
                        </td>
                        <td className="px-2 py-2 text-[#F2F0E6]/85">
                          {MODE_INFO[h.mode].label} · {MAPS[h.mapId].name}
                        </td>
                        <td className="px-2 py-2 text-[#F2F0E6]/80">{WEAPONS[h.weapon].name}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">
                          {h.kos} / {h.deaths}
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">{h.drawingsCreated}</td>
                        <td className="pl-2 py-2 text-right text-[#F2F0E6]/65">
                          {h.isOnline ? 'ONLINE' : 'CPU'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#F2F0E6]/25 px-5 py-3">
          <button
            type="button"
            disabled={records.matches === 0}
            onClick={onReset}
            className="chalk-btn flex cursor-pointer items-center gap-1.5 rounded-sm px-3.5 py-2 text-xs text-[#F4A28C] disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>戦績リセット</span>
          </button>
          <button type="button" onClick={onClose} className="chalk-btn-primary cursor-pointer rounded-sm px-6 py-2 text-sm font-semibold">
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}

function StatCell({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  accent: string;
}) {
  return (
    <div className="rounded-sm border border-[#F2F0E6]/25 bg-[#10251C]/72 p-3">
      <div className="text-[11px] text-[#F2F0E6]/65">{label}</div>
      <div className="mt-0.5 font-mono text-2xl font-bold tabular-nums" style={{ color: accent }}>
        {value}
      </div>
      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#F2F0E6]/70">{sub}</div>
    </div>
  );
}
