import { X } from 'lucide-react';
import { HudSnapshot, NetSimConfig } from '../shared/types';

interface DebugOverlayProps {
  hud: HudSnapshot;
  onNetSimChange: (next: NetSimConfig) => void;
  onForceDisconnect: () => void;
  onClose: () => void;
}

const PRESETS = [
  { label: 'OFF', latency: 0, jitter: 0, drop: 0 },
  { label: '20ms', latency: 20, jitter: 4, drop: 0 },
  { label: '50ms', latency: 50, jitter: 10, drop: 0 },
  { label: '100ms', latency: 100, jitter: 20, drop: 2 },
  { label: '200ms', latency: 200, jitter: 20, drop: 6 },
];

export function DebugOverlay({ hud, onNetSimChange, onForceDisconnect, onClose }: DebugOverlayProps) {
  const ns = hud.netSim;

  return (
    <div className="fixed left-3 top-14 z-40 w-[290px] max-h-[72dvh] bg-[#0F1419]/92 border border-white/20 rounded-xl flex flex-col overflow-hidden pointer-events-auto">
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 shrink-0">
        <span className="font-mono-tabular text-[11px] font-bold text-[#38BDF8]">DEBUG · NET SIM</span>
        <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 space-y-3 ipad-scroll text-[11px] font-mono-tabular">
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-slate-300">
          <div>FPS: <span className="text-white font-bold">{hud.fps}</span></div>
          <div>QUAL: <span className="text-white font-bold">{hud.qualityActive}</span></div>
          <div>Ping: <span className="text-white font-bold">{hud.ping}ms</span></div>
          <div>RTT: <span className="text-white font-bold">{hud.rtt}ms</span></div>
          <div>Jitter: <span className="text-white font-bold">{hud.jitter}ms</span></div>
          <div>Loss: <span className="text-white font-bold">{hud.packetLossPct}%</span></div>
          <div>BW: <span className="text-white font-bold">{hud.bandwidthKbps}kbps</span></div>
          <div>Phys: <span className="text-white font-bold">{hud.physicsMs}ms</span></div>
          <div>Ragdoll: <span className="text-white font-bold">{hud.ragdollBodyCount}</span></div>
          <div>Parts: <span className="text-white font-bold">{hud.particleCount}</span></div>
          <div>Cells: <span className="text-white font-bold">{hud.paintedCellCount}/{hud.totalCellCount}</span></div>
          <div>Delay: <span className="text-white font-bold">{hud.serverDelayMs}ms</span></div>
          <div className="col-span-2">Reconcile count: <span className="text-amber-300 font-bold">{hud.reconcileCount}</span></div>
        </div>

        <div className="pt-2 border-t border-white/10 space-y-2">
          <div className="text-slate-400">通信シミュレーター（遅延・欠落・一時切断）</div>
          <div className="grid grid-cols-5 gap-1">
            {PRESETS.map(p => (
              <button
                key={p.label}
                onClick={() =>
                  onNetSimChange({
                    enabled: p.latency > 0,
                    latencyMs: p.latency,
                    jitterMs: p.jitter,
                    packetDropPct: p.drop,
                    frozen: false,
                  })
                }
                className={`py-1.5 rounded text-[10px] font-bold cursor-pointer ${
                  (p.latency === 0 && !ns.enabled) || (ns.enabled && ns.latencyMs === p.latency)
                    ? 'bg-[#0066FF] text-white'
                    : 'bg-[#1C2430] text-slate-300'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5">
            <button
              onClick={() => onNetSimChange({ ...ns, enabled: true, frozen: !ns.frozen })}
              className={`flex-1 py-1.5 rounded text-[10px] font-bold cursor-pointer ${
                ns.frozen ? 'bg-rose-600 text-white' : 'bg-[#1C2430] text-slate-200'
              }`}
            >
              {ns.frozen ? '送信再開' : '一時停止'}
            </button>
            {hud.isOnline && (
              <button
                onClick={onForceDisconnect}
                className="flex-1 py-1.5 rounded bg-amber-600/80 hover:bg-amber-600 text-white text-[10px] font-bold cursor-pointer"
              >
                切断→再接続
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
