import { X } from 'lucide-react';

export function TutorialOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091812]/80 p-4">
      <div className="chalk-surface flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-sm">
        <div className="flex items-center justify-between border-b border-[#F2F0E6]/25 px-5 py-3.5">
          <h2 className="text-2xl font-bold text-[#F7D560]" style={{ fontFamily: 'var(--font-display)' }}>
            HOW TO PLAY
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

        <div className="chalk-scroll space-y-5 overflow-y-auto p-5 text-sm leading-relaxed">
          <section>
            <h3 className="mb-2 font-semibold text-[#F7D560]">01. 基本操作（PC）</h3>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-[#F2F0E6]/90 sm:text-sm">
              <div><span className="font-mono text-[#F7D560]">A / D</span> 左右移動</div>
              <div><span className="font-mono text-[#F7D560]">Space</span> ジャンプ</div>
              <div><span className="font-mono text-[#F7D560]">Shift</span> ダッシュ回避</div>
              <div><span className="font-mono text-[#F7D560]">左クリック</span> 通常攻撃</div>
              <div><span className="font-mono text-[#F7D560]">右クリック長押し</span> 即描画（離すと戦闘へ）</div>
              <div><span className="font-mono text-[#F7D560]">Q / Tab</span> 描画 ⇄ 戦闘 切替</div>
              <div><span className="font-mono text-[#F7D560]">マウスホイール</span> 描画タイプ切替</div>
              <div><span className="font-mono text-[#F7D560]">E</span> 武器スキル</div>
              <div><span className="font-mono text-[#F7D560]">F</span> 黒板消し（消去）</div>
              <div><span className="font-mono text-[#F7D560]">1 / 2</span> チョーク属性スキル</div>
              <div><span className="font-mono text-[#F7D560]">Z / X / C / V / B</span> 描画タイプ選択</div>
            </div>
          </section>

          <section className="border-t border-[#F2F0E6]/20 pt-4">
            <h3 className="mb-2 font-semibold text-[#88DE9D]">02. 自由描画のルール</h3>
            <p className="text-xs text-[#F2F0E6]/85 sm:text-sm">
              Qキー（または「描画」ボタン）を押して黒板をドラッグすると、チョークが物理的な足場・防御壁・トゲ・バネ・一方通行床になります。
              最大同時描画は1人8個、寿命は15秒。敵の内部やスポーン地点を塞ぐことはできません。
            </p>
          </section>

          <section className="border-t border-[#F2F0E6]/20 pt-4">
            <h3 className="mb-2 font-semibold text-[#72CCF0]">03. 黒板消しで戦術を破壊</h3>
            <p className="text-xs text-[#F2F0E6]/85 sm:text-sm">
              Fキー（または「消し」ボタン）で前方の描画物を一気に消去できます。敵の描画物を消すとチョークが少量回復します。
            </p>
          </section>

          <section className="border-t border-[#F2F0E6]/20 pt-4">
            <h3 className="mb-2 font-semibold text-[#F27D7A]">04. iPad / スマートフォン</h3>
            <p className="text-xs text-[#F2F0E6]/85 sm:text-sm">
              左スティックで移動、右ボタンで攻撃・ジャンプ・ダッシュ・スキル・描画・消去が行えます。描画モードON中は画面をなぞって線を描けます。
            </p>
          </section>
        </div>

        <div className="flex justify-end border-t border-[#F2F0E6]/25 px-5 py-3">
          <button type="button" onClick={onClose} className="chalk-btn-primary cursor-pointer rounded-sm px-6 py-2 text-sm font-semibold">
            わかった！
          </button>
        </div>
      </div>
    </div>
  );
}
