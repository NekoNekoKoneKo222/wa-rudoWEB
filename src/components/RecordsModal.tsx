import React from 'react';
import { Award, Shield, Trophy, X } from 'lucide-react';
import { masteryLevelFromXp, SPECIAL_KO_META } from '../game/specialKo';
import { PlayerProgress } from '../game/types';
import { WEAPON_LIST } from '../game/weapons';

interface RecordsModalProps {
  progress: PlayerProgress;
  onSelectTitle: (title: string) => void;
  onClose: () => void;
}

export const RecordsModal: React.FC<RecordsModalProps> = ({ progress, onSelectTitle, onClose }) => {
  const rec = progress.records;
  const stats = [
    { label: '総KO数', value: progress.totalKOs },
    { label: '勝利数', value: progress.wins },
    { label: '試合数', value: progress.matchesPlayed },
    { label: '隕石KO', value: rec?.meteorKos ?? 0 },
    { label: '連鎖KO', value: rec?.chainKos ?? 0 },
    { label: '最大連鎖', value: rec?.maxChainCount ?? 0 },
    { label: '最長撃破距離', value: `${rec?.longestShot ?? 0}u` },
    { label: '破壊した小惑星', value: rec?.asteroidsDestroyed ?? 0 },
  ];

  const titles = rec?.titles ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-slate-900/95 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-amber-300" />
            <div>
              <h2 className="text-xl font-black tracking-wide text-white">RECORDS & MASTERY</h2>
              <p className="text-xs text-slate-400">
                現在の称号: <span className="font-bold text-amber-300">{progress.activeTitle || 'なし'}</span>
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl bg-white/10 p-2 hover:bg-white/20">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Core stats grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="text-[11px] font-bold text-slate-400">{s.label}</div>
                <div className="mt-1 font-mono text-2xl font-black text-white">{s.value}</div>
              </div>
            ))}
          </div>

          {/* Titles */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-black tracking-wider text-amber-300">
              <Award className="h-4 w-4" />
              獲得称号（クリックで設定）
            </div>
            {titles.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-slate-400">
                特殊KOを達成すると称号が解放されます。
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onSelectTitle('')}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                    !progress.activeTitle
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  表示なし
                </button>
                {titles.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onSelectTitle(t)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                      progress.activeTitle === t
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 8 Special KOs */}
          <div className="space-y-2">
            <div className="text-xs font-black tracking-wider text-sky-300">特殊KO達成回数</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {Object.values(SPECIAL_KO_META).map((sk) => {
                const count = rec?.specialKoCounts?.[sk.id] ?? 0;
                return (
                  <div
                    key={sk.id}
                    className="rounded-2xl border border-white/10 bg-white/5 p-3"
                    style={{ borderColor: count > 0 ? `${sk.color}66` : undefined }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black" style={{ color: sk.color }}>
                        {sk.label}
                      </span>
                      <span className="font-mono text-sm font-black text-white">{count}</span>
                    </div>
                    <div className="mt-1 text-[10px] text-slate-400">
                      {sk.japaneseTitle}・+{sk.masteryXpBonus}XP
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 13 Weapon Mastery */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-black tracking-wider text-emerald-300">
              <Shield className="h-4 w-4" />
              武器マスタリー (全13武器)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {WEAPON_LIST.map((w) => {
                const entry = rec?.mastery?.[w.id];
                const xp = entry?.xp ?? 0;
                const info = masteryLevelFromXp(xp);
                const pct = info.need > 0 ? Math.min(100, Math.round((info.cur / info.need) * 100)) : 100;
                return (
                  <div key={w.id} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span style={{ color: w.accent }}>{w.name}</span>
                      <span className="font-mono text-white">Lv.{info.level}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full transition-all" style={{ width: `${pct}%`, backgroundColor: w.accent }} />
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                      <span>KO: {entry?.kos ?? 0}</span>
                      <span className="font-mono">{xp} XP</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
