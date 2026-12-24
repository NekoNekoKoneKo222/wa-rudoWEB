import { ScreenId } from '../shared/types';
import { Crosshair, Play, Settings, Swords, Wifi } from 'lucide-react';

interface TitleScreenProps {
  onPlayLocal: () => void;
  onPlayOnline: () => void;
  onTraining: () => void;
  onWeapons: () => void;
  onSettings: () => void;
  screen: ScreenId;
}

export function TitleScreen({
  onPlayLocal,
  onPlayOnline,
  onTraining,
  onWeapons,
  onSettings,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-12 safe-area-inset ipad-scroll pointer-events-auto bg-gradient-to-r from-[#0F1419]/88 via-[#0F1419]/58 to-[#0F1419]/20">
      {/* Subtle Top Strip */}
      <div className="flex items-center justify-between gap-4">
        <div className="font-mono-tabular text-xs font-medium tracking-[0.16em] text-slate-300 whitespace-nowrap">
          PAINT PHYSICS <span className="mx-2 text-slate-500">·</span> v1.0 FLUID IMPACT
        </div>
        <button
          onClick={onSettings}
          className="flex items-center gap-2 px-4 py-2 text-xs font-semibold tracking-wider text-slate-100 bg-[#1B222C]/90 border border-white/15 rounded-lg hover:bg-[#27313F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Settings className="w-4 h-4" />
          SETTINGS
        </button>
      </div>

      {/* Primary Hero Anchor — left-aligned over live AI paint physics battle */}
      <div className="my-auto py-8 max-w-xl">
        <div className="font-mono-tabular text-xs font-semibold tracking-[0.2em] text-[#FF8566] mb-3">
          2D PHYSICS ARENA · RAGDOLL · INK TURF
        </div>
        <h1 className="font-display font-extrabold text-[clamp(3.6rem,9vw,6.8rem)] leading-[0.88] tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)]">
          PAINT<br />
          <span className="text-[#FF4D2A]">PHYSICS</span>
        </h1>
        <p className="mt-4 text-sm md:text-base text-slate-200 max-w-md leading-relaxed">
          飛散・滴下・流動する8種類の物理インクと、10関節ラグドールコンボ。サーバー権威型60Hz同期による超低遅延オンライン対戦。
        </p>

        {/* Primary Action Stack */}
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            onClick={onPlayLocal}
            className="flex items-center gap-2.5 px-7 py-3.5 bg-[#FF4D2A] hover:bg-[#FF6142] active:scale-[0.98] text-white font-display font-bold text-xl tracking-wider rounded-lg shadow-[0_6px_20px_rgba(255,77,42,0.35)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            PLAY
          </button>
          <button
            onClick={onPlayOnline}
            className="flex items-center gap-2.5 px-6 py-3.5 bg-[#0066FF] hover:bg-[#1E78FF] active:scale-[0.98] text-white font-display font-bold text-xl tracking-wider rounded-lg shadow-[0_6px_20px_rgba(0,102,255,0.32)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wifi className="w-5 h-5" />
            ONLINE
          </button>
        </div>

        {/* Secondary Navigation Row */}
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            onClick={onTraining}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#1B222C]/92 hover:bg-[#26303E] border border-white/15 text-slate-100 font-display font-bold text-base tracking-wider rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Crosshair className="w-4 h-4 text-[#38BDF8]" />
            TRAINING
          </button>
          <button
            onClick={onWeapons}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#1B222C]/92 hover:bg-[#26303E] border border-white/15 text-slate-100 font-display font-bold text-base tracking-wider rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Swords className="w-4 h-4 text-[#F59E0B]" />
            WEAPONS
          </button>
        </div>
      </div>

      {/* Minimal Bottom Metadata Line */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 font-mono-tabular">
        <span>8 WEAPONS</span>
        <span className="text-slate-500">·</span>
        <span>8 INK PHYSICS</span>
        <span className="text-slate-500">·</span>
        <span>4 MODES</span>
        <span className="text-slate-500">·</span>
        <span>6 MAPS</span>
        <span className="text-slate-500">·</span>
        <span>PC / iPad / Mobile</span>
      </div>
    </div>
  );
}
