import { RotateCcw, Trophy } from 'lucide-react';
import { MatchSummary, Team, TEAM_COLORS, WEAPONS } from '../shared/types';

interface ResultsScreenProps {
  summary: MatchSummary;
  onRematch: () => void;
  onLobby: () => void;
  onTitle: () => void;
}

export function ResultsScreen({ summary, onRematch, onLobby, onTitle }: ResultsScreenProps) {
  const winCol = TEAM_COLORS[summary.winner];

  return (
    <div className="fixed inset-0 z-40 bg-[#0F1419]/95 ipad-scroll safe-area-inset">
      <div className="max-w-4xl mx-auto px-5 py-8 md:py-12 pb-20">
        {/* Winner Header */}
        <div className="text-center pb-6 border-b border-white/10">
          <div className="inline-flex items-center gap-2 text-xs font-mono-tabular text-amber-300 tracking-widest mb-2">
            <Trophy className="w-4 h-4" />
            MATCH RESULT · {summary.mode}
          </div>
          <h1
            className="font-display font-extrabold text-5xl md:text-7xl tracking-tight"
            style={{ color: summary.winner === Team.NEUTRAL ? '#F8FAFC' : winCol.bright }}
          >
            {summary.winner === Team.NEUTRAL ? 'DRAW GAME' : `${winCol.nameJa} VICTORY`}
          </h1>

          {/* Turf Ratio Bar */}
          <div className="max-w-xl mx-auto mt-6">
            <div className="flex justify-between font-mono-tabular text-sm font-bold mb-2">
              <span className="text-[#FF8566]">ORANGE {summary.orangeTurf}% ({summary.orangeScore})</span>
              <span className="text-[#4DA3FF]">BLUE {summary.blueTurf}% ({summary.blueScore})</span>
            </div>
            <div className="h-5 bg-slate-800 rounded-md overflow-hidden flex">
              <div
                className="h-full bg-[#FF4D2A]"
                style={{ width: `${Math.max(5, Math.min(95, (summary.orangeTurf / Math.max(0.1, summary.orangeTurf + summary.blueTurf)) * 100))}%` }}
              />
              <div className="h-full bg-[#0066FF] flex-1" />
            </div>
            <div className="mt-3 text-xs font-mono-tabular text-slate-300">
              MVP: <span className="font-bold text-amber-300">{summary.mvpName}</span> · KO {summary.orangeKos} - {summary.blueKos}
            </div>
          </div>
        </div>

        {/* Player Breakdown Table */}
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-xs font-mono-tabular border-collapse">
            <thead>
              <tr className="text-slate-400 border-b border-white/10">
                <th className="py-2.5 pr-3">PLAYER</th>
                <th className="py-2.5 pr-3">WEAPON</th>
                <th className="py-2.5 pr-3 text-right">KO</th>
                <th className="py-2.5 pr-3 text-right">DMG</th>
                <th className="py-2.5 pr-3 text-right">MAX CMB</th>
                <th className="py-2.5 text-right">PAINT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {summary.players.map(p => (
                <tr key={p.id} className="text-slate-100">
                  <td className="py-3 pr-3 font-semibold flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: TEAM_COLORS[p.team].main }} />
                    <span>{p.name}</span>
                    {p.id === summary.mvpId && <span className="text-amber-300 text-[10px]">MVP</span>}
                  </td>
                  <td className="py-3 pr-3 text-slate-300">{WEAPONS[p.weapon]?.nameJa}</td>
                  <td className="py-3 pr-3 text-right">{p.kos}</td>
                  <td className="py-3 pr-3 text-right">{p.damageDealt}</td>
                  <td className="py-3 pr-3 text-right">{p.maxCombo}</td>
                  <td className="py-3 text-right">{p.paintCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Actions */}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            onClick={onRematch}
            className="flex items-center gap-2 px-7 py-3 bg-[#FF4D2A] hover:bg-[#FF6142] text-white font-display font-bold text-xl tracking-wider rounded-lg cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
            再戦
          </button>
          <button
            onClick={onLobby}
            className="px-6 py-3 bg-[#1E2733] hover:bg-[#2A3544] border border-white/15 text-white font-display font-bold text-xl tracking-wider rounded-lg cursor-pointer"
          >
            ロビーへ
          </button>
          <button
            onClick={onTitle}
            className="px-6 py-3 bg-[#1E2733] hover:bg-[#2A3544] border border-white/15 text-slate-300 font-display font-bold text-xl tracking-wider rounded-lg cursor-pointer"
          >
            TITLE
          </button>
        </div>
      </div>
    </div>
  );
}
