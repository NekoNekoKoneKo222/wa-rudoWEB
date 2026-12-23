import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { CHALK_COLORS, HatStyle, PlayerCustomization } from '../../shared/types';
import { drawStickPlayer } from '../game/chalkRenderer';

interface CustomizeModalProps {
  customization: PlayerCustomization;
  onChange: (next: PlayerCustomization) => void;
  onClose: () => void;
}

const HATS: Array<{ id: HatStyle; label: string }> = [
  { id: 'none', label: 'なし' },
  { id: 'headband', label: 'ハチマキ' },
  { id: 'cap', label: 'キャップ' },
  { id: 'crown', label: '王冠' },
  { id: 'halo', label: '天使リング' },
  { id: 'glasses', label: 'メガネ' },
];

export function CustomizeModal({ customization, onChange, onClose }: CustomizeModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();
    const render = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.fillStyle = '#1B3A2E';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'rgba(242,240,230,0.08)';
      for (let x = 20; x < canvas.width; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      ctx.strokeStyle = '#F2F0E6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(30, 178);
      ctx.lineTo(canvas.width - 30, 178);
      ctx.stroke();

      ctx.translate(canvas.width * 0.5, 130);
      ctx.scale(1.45, 1.45);
      drawStickPlayer(
        ctx,
        {
          id: 'preview',
          name: customization.name,
          chalkColor: customization.chalkColor,
          hat: customization.hat,
          isCpu: false,
          connected: true,
          ready: true,
          team: 0,
          weapon: customization.weapon,
          elements: customization.elements,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          facing: 1,
          aimAngle: -0.15 + Math.sin(t * 2) * 0.12,
          grounded: true,
          coyoteTimer: 0,
          jumpBufferTimer: 0,
          hp: 100,
          maxHp: 100,
          chalk: 100,
          maxChalk: 100,
          alive: true,
          eliminated: false,
          respawnTimer: 0,
          invincibleTimer: 0,
          hurtTimer: 0,
          attackTimer: 0,
          attackCooldown: 0,
          comboStep: 0,
          comboResetTimer: 0,
          skillCooldown: 0,
          skillMaxCooldown: 8,
          elementCooldowns: [0, 0],
          eraserCooldown: 0,
          eraserAnimTimer: 0,
          dashTimer: 0,
          dashCooldown: 0,
          dashDir: 1,
          walkCycle: t * 4,
          squashX: 1,
          squashY: 1,
          status: {
            burnTimer: 0,
            burnTick: 0,
            burnOwnerId: null,
            freezeTimer: 0,
            inkTimer: 0,
            gravityTimer: 0,
            nextAttackBurn: false,
            statusImmunityTimer: 0,
          },
          stats: { kos: 0, deaths: 0, damageDealt: 0, drawingsCreated: 0, drawingsDestroyed: 0 },
        },
        false,
        false,
        t
      );
      ctx.restore();
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [customization]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#091812]/78 p-4">
      <div className="chalk-surface flex w-full max-w-2xl flex-col overflow-hidden rounded-sm">
        <div className="flex items-center justify-between border-b border-[#F2F0E6]/25 px-5 py-3.5">
          <h2 className="text-2xl font-bold tracking-wide text-[#72CCF0]" style={{ fontFamily: 'var(--font-display)' }}>
            CUSTOMIZE
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="chalk-btn flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm"
            aria-label="閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-5 p-5 sm:grid-cols-[220px_1fr]">
          <div className="flex flex-col items-center">
            <canvas ref={canvasRef} width={220} height={210} className="w-full rounded-sm border-2 border-[#F2F0E6]/40" />
          </div>

          <div className="flex flex-col gap-4">
            <label className="block">
              <span className="text-xs font-semibold text-[#F2F0E6]/80">プレイヤー名</span>
              <input
                type="text"
                maxLength={14}
                value={customization.name}
                onChange={(e) => onChange({ ...customization, name: e.target.value })}
                className="mt-1.5 w-full rounded-sm border-2 border-[#F2F0E6]/40 bg-[#11271E] px-3 py-2 text-sm text-[#F2F0E6] outline-none focus:border-[#F7D560]"
                placeholder="なまえを入力"
              />
            </label>

            <div>
              <span className="text-xs font-semibold text-[#F2F0E6]/80">チョークの色</span>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {CHALK_COLORS.map((c) => {
                  const active = customization.chalkColor === c.hex;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onChange({ ...customization, chalkColor: c.hex })}
                      className={`flex cursor-pointer items-center justify-center rounded-sm border-2 py-2 text-xs transition-colors ${
                        active ? 'border-[#F7D560] bg-[#1F4234]' : 'border-[#F2F0E6]/25 bg-[#122A20]'
                      }`}
                    >
                      <span className="h-4 w-4 rounded-full border border-black/25" style={{ backgroundColor: c.hex }} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="text-xs font-semibold text-[#F2F0E6]/80">アクセサリー</span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {HATS.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onChange({ ...customization, hat: h.id })}
                    className={`cursor-pointer rounded-sm border px-2 py-2 text-xs font-medium transition-colors ${
                      customization.hat === h.id
                        ? 'border-[#F7D560] bg-[#F7D560]/18 text-[#FFF6CF]'
                        : 'border-[#F2F0E6]/25 bg-[#122A20] text-[#F2F0E6]/80 hover:border-[#F2F0E6]/55'
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-[#F2F0E6]/25 px-5 py-3">
          <button type="button" onClick={onClose} className="chalk-btn-primary cursor-pointer rounded-sm px-6 py-2 text-sm font-semibold">
            保存して閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
