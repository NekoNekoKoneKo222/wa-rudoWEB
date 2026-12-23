import { RotateCcw, Home, Trophy } from 'lucide-react';
import { MatchResultSummary } from '../../shared/types';
import { WEAPONS } from '../../shared/weapons';

interface ResultModalProps {
  result: MatchResultSummary;
  isOnline: boolean;
  onRematch: () => void;
  onReturnLobby?: () => void;
  onBackTitle: () => void;
}

export function ResultModal({
  result,
  isOnline,
  onRematch,
  onReturnLobby,
  onBackTitle,
}: ResultModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#081510]/85 p-4">
      <div className="chalk-surface flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-sm">
        <div className="border-b border-[#F2F0E6]/25 px-6 py-5 text-center">
          <div className="inline-flex items-center gap-2 text-[#F7D560]">
            <Trophy className="h-6 w-6" />
            <span className="text-sm font-semibold tracking-widest">MATCH RESULT</span>
          </div>
          <h2
            className="chalk-title-shadow mt-1 text-4xl font-bold text-[#F2F0E6]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {result.winnerLabel}
          </h2>
        </div>

        <div className="chalk-scroll flex-1 overflow-auto p-5">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#F2F0E6]/30 text-[#F2F0E6]/70">
                <th className="py-2 pr-3 font-medium">プレイヤー</th>
                <th className="px-2 py-2 font-medium">武器</th>
                <th className="px-2 py-2 text-right font-medium">KO</th>
                <th className="px-2 py-2 text-right font-medium">デス</th>
                <th className="px-2 py-2 text-right font-medium">ダメージ</th>
                <th className="px-2 py-2 text-right font-medium">描画</th>
                <th className="pl-2 py-2 text-right font-medium">破壊</th>
              </tr>
            </thead>
            <tbody>
              {result.players.map((p, idx) => {
                const isWinner = result.winnerIds.includes(p.id);
                return (
                  <tr
                    key={p.id}
                    className={`border-b border-[#F2F0E6]/12 ${isWinner ? 'bg-[#F7D560]/10' : ''}`}
                  >
                    <td className="py-2.5 pr-3 font-semibold" style={{ color: p.chalkColor }}>
                      {idx + 1}. {p.name} {p.isCpu ? '(CPU)' : ''}
                    </td>
                    <td className="px-2 py-2.5 text-[#F2F0E6]/80">{WEAPONS[p.weapon].name}</td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-[#F7D560]">{p.kos}</td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums">{p.deaths}</td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums">{p.damageDealt}</td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums">{p.drawingsCreated}</td>
                    <td className="pl-2 py-2.5 text-right font-mono tabular-nums">{p.drawingsDestroyed}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#F2F0E6]/25 px-6 py-4">
          <button
            type="button"
            onClick={onBackTitle}
            className="chalk-btn flex cursor-pointer items-center gap-2 rounded-sm px-4 py-2 text-sm font-semibold"
          >
            <Home className="h-4 w-4" />
            <span>タイトルへ</span>
          </button>
          {isOnline && onReturnLobby && (
            <button
              type="button"
              onClick={onReturnLobby}
              className="chalk-btn cursor-pointer rounded-sm px-4 py-2 text-sm font-semibold"
            >
              ロビーに戻る
            </button>
          )}
          <button
            type="button"
            onClick={onRematch}
            className="chalk-btn-primary flex cursor-pointer items-center gap-2 rounded-sm px-6 py-2 text-sm font-bold"
          >
            <RotateCcw className="h-4 w-4" />
            <span>再戦する</span>
          </button>
        </div>
      </div>
    </div>
  );
}
