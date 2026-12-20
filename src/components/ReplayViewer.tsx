import React, { useEffect, useState } from 'react';
import { Film, Pause, Play, X } from 'lucide-react';
import { BestMomentClip, ReplayFrame } from '../game/types';

interface ReplayViewerProps {
  clip: BestMomentClip;
  onRenderFrame: (frame: ReplayFrame, focusPlayerId: string | null) => void;
  onClose: () => void;
}

export const ReplayViewer: React.FC<ReplayViewerProps> = ({ clip, onRenderFrame, onClose }) => {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(0.5);
  const [focusId, setFocusId] = useState<string | null>(clip.focusPlayerId);

  const total = clip.frames.length;
  const players = clip.frames[Math.min(index, total - 1)]?.players ?? [];

  useEffect(() => {
    const frame = clip.frames[Math.min(Math.max(0, Math.floor(index)), total - 1)];
    if (frame) onRenderFrame(frame, focusId);
  }, [clip, index, focusId, onRenderFrame, total]);

  useEffect(() => {
    if (!playing || total <= 1) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += dt * 16 * speed;
      if (acc >= 1) {
        const step = Math.floor(acc);
        acc -= step;
        setIndex((prev) => {
          const next = prev + step;
          if (next >= total - 1) return 0;
          return next;
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, total]);

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-0 z-40 flex flex-col justify-between p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-slate-950/85 px-4 py-2 backdrop-blur-md">
          <Film className="h-4 w-4 text-amber-300" />
          <div>
            <div className="text-[10px] font-bold tracking-widest text-amber-300">BEST MOMENT</div>
            <div className="text-sm font-black text-white">{clip.label}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/85 px-3.5 py-2 text-xs font-bold text-slate-100 hover:bg-white/15"
        >
          <X className="h-4 w-4" />
          閉じる
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-2xl flex-col gap-2.5 rounded-2xl border border-white/15 bg-slate-950/88 p-3.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={Math.max(0, total - 1)}
            value={Math.min(index, Math.max(0, total - 1))}
            onChange={(e) => {
              setPlaying(false);
              setIndex(Number(e.target.value));
            }}
            className="flex-1 accent-amber-400"
          />
          <span className="w-12 text-right font-mono text-xs text-slate-300">
            {index + 1}/{total}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1">
            {[0.25, 0.5, 1, 2].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className={`rounded-lg px-2 py-1 font-bold ${
                  speed === s ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-300 hover:bg-white/20'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-[10px] text-slate-400">カメラ:</span>
            <button
              type="button"
              onClick={() => setFocusId(null)}
              className={`rounded-lg px-2 py-1 font-bold ${
                focusId === null ? 'bg-sky-400 text-slate-950' : 'bg-white/10 text-slate-300'
              }`}
            >
              全体
            </button>
            {players.slice(0, 6).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setFocusId(p.id)}
                className={`rounded-lg px-2 py-1 font-bold ${
                  focusId === p.id ? 'bg-sky-400 text-slate-950' : 'bg-white/10 text-slate-300'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
