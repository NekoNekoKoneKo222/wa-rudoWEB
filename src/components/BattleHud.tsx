import React from 'react';
import { CheckCircle2, Circle, Flag, Menu, Magnet, Orbit, ShieldAlert, Trophy, Zap } from 'lucide-react';
import { TUTORIAL_STEPS } from '../game/config';
import { getPlayerRanks } from '../game/sim';
import { SUPPLY_ITEMS } from '../game/supplyItems';
import { HudSnapshot, WeaponId } from '../game/types';
import { WEAPON_LIST, WEAPONS_BY_ID } from '../game/weapons';
import { WeaponArtwork } from './WeaponArtwork';

interface Props {
  hud: HudSnapshot;
  showScoreboard: boolean;
  onOpenMenu: () => void;
  onToggleNoCooldown?: () => void;
  onTrainingWeaponChange?: (id: WeaponId) => void;
  touchMode?: boolean;
}

function formatClock(sec: number): string {
  if (sec < 0) return '∞';
  const total = Math.max(0, Math.ceil(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function BattleHud({
  hud,
  showScoreboard,
  onOpenMenu,
  onToggleNoCooldown,
  onTrainingWeaponChange,
  touchMode = false,
}: Props) {
  const local = hud.players.find((p) => p.id === hud.localId);
  const rankMap = getPlayerRanks(hud.players, hud.mode);
  const rank = local ? rankMap.get(local.id) ?? 1 : 1;
  const weapon = local ? WEAPONS_BY_ID[local.weaponId] : WEAPONS_BY_ID.rocket;
  const skillPct =
    local && local.skillMaxCooldown > 0
      ? Math.max(0, Math.min(100, (1 - local.skillCooldown / local.skillMaxCooldown) * 100))
      : 100;

  return (
    <div className="fixed inset-0 pointer-events-none z-10 flex flex-col justify-between p-4 sm:p-5">
      {/* 上部バー */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-4 bg-slate-950/70 border border-slate-700/60 px-4 py-2 rounded-lg">
          <div className="flex items-baseline gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-400 self-center" />
            <span className="font-display font-bold text-lg tabular-nums text-white">{rank}位</span>
            <span className="text-xs text-slate-400">/ {hud.players.length}</span>
          </div>
          <span className="text-slate-600">·</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-slate-400">撃破</span>
            <span className="font-mono font-bold text-base tabular-nums text-sky-300">
              {local?.kos ?? 0}
            </span>
          </div>
          {hud.mode === 'survival' && (
            <>
              <span className="text-slate-600">·</span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs text-slate-400">残機</span>
                <span className="font-mono font-bold text-base tabular-nums text-rose-300">
                  {local?.lives ?? 0}
                </span>
              </div>
            </>
          )}
          {hud.mode === 'orbit_race' && hud.checkpointCount > 0 && (
            <>
              <span className="text-slate-600">·</span>
              <div className="flex items-center gap-1.5">
                <Flag className="w-3.5 h-3.5 text-emerald-400" />
                <span className="font-mono font-bold text-sm tabular-nums text-emerald-300">
                  CP {Math.min(hud.checkpointCount, local?.checkpointIndex ?? 0)}/{hud.checkpointCount}
                </span>
              </div>
            </>
          )}
          {hud.isOnline && (
            <>
              <span className="text-slate-600">·</span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  hud.connectionStatus === 'reconnecting'
                    ? 'text-amber-400'
                    : hud.ping > 120
                      ? 'text-rose-400'
                      : 'text-emerald-300'
                }`}
              >
                {hud.connectionStatus === 'reconnecting' ? '再接続中...' : `${hud.ping} ms`}
              </span>
            </>
          )}
        </div>

        <div className="bg-slate-950/75 border border-slate-700/60 px-5 py-2 rounded-lg text-center min-w-[96px]">
          <div className="font-mono font-bold text-xl tabular-nums text-white leading-none">
            {formatClock(hud.timeRemaining)}
          </div>
        </div>

        <button
          type="button"
          data-allow-click
          onClick={onOpenMenu}
          className="pointer-events-auto flex items-center gap-2 bg-slate-950/70 hover:bg-slate-800/90 border border-slate-700/60 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-100 transition-colors cursor-pointer"
        >
          <Menu className="w-4 h-4" />
          <span>メニュー</span>
        </button>
      </div>

      {/* 中央通知 */}
      <div className="flex flex-col items-center gap-2 my-auto pointer-events-none">
        {hud.phase === 'COUNTDOWN' && (
          <div className="font-display font-extrabold text-7xl text-white drop-shadow-[0_4px_18px_rgba(56,189,248,0.6)] tabular-nums">
            {Math.ceil(hud.countdown)}
          </div>
        )}

        {(hud.disasterWarning || hud.disasterActive) && hud.disasterBanner && (
          <div
            className={`flex items-center gap-2.5 px-5 py-2 rounded-lg border text-sm font-display font-bold tracking-wide ${
              hud.disasterWarning
                ? 'bg-amber-500/20 border-amber-400/80 text-amber-200'
                : 'bg-rose-500/20 border-rose-400/80 text-rose-100'
            }`}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{hud.disasterBanner}</span>
            <span className="font-mono tabular-nums text-xs opacity-90">
              {hud.disasterTimer.toFixed(1)}秒
            </span>
          </div>
        )}

        {hud.outOfBoundsDist > 0.72 && local && local.respawnTimer <= 0 && (
          <div className="px-4 py-1.5 rounded-lg bg-rose-600/30 border border-rose-400 text-xs font-bold tracking-wider text-rose-100">
            戦闘エリアに戻ってください
          </div>
        )}

        {hud.specialKoBanner && (
          <div
            className="px-6 py-2.5 rounded-xl border-2 bg-slate-950/90 text-center shadow-2xl"
            style={{ borderColor: hud.specialKoBanner.color }}
          >
            <div
              className="font-display font-black text-xl tracking-wider"
              style={{ color: hud.specialKoBanner.color }}
            >
              {hud.specialKoBanner.label}
            </div>
            <div className="text-[11px] font-bold text-slate-200">{hud.specialKoBanner.sub}</div>
          </div>
        )}

        {(hud.recentChainCount ?? 0) >= 2 && (
          <div className="px-3.5 py-1 rounded-full bg-orange-500/25 border border-orange-400/80 text-xs font-mono font-black text-orange-200">
            CHAIN x{hud.recentChainCount}
          </div>
        )}

        {local && local.respawnTimer > 0 && !local.eliminated && (
          <div className="px-5 py-2.5 rounded-lg bg-slate-950/85 border border-slate-600 text-center">
            <div className="text-xs text-slate-400">リスポーンまで</div>
            <div className="font-mono text-2xl font-bold text-white tabular-nums">
              {local.respawnTimer.toFixed(1)}秒
            </div>
          </div>
        )}
      </div>

      {/* 天体観測モード専用ステータスHUD */}
      {local && (local.observationTimer ?? 0) > 0 && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 pointer-events-none flex items-center gap-3 px-4 py-1.5 rounded-lg border border-indigo-400/75 bg-slate-950/85 shadow-[0_0_24px_rgba(129,140,248,0.3)] text-xs">
          <span className="font-display font-bold tracking-wider text-indigo-200">
            天体観測モード
          </span>
          <span className="font-mono font-bold tabular-nums text-white">
            {(local.observationTimer ?? 0).toFixed(1)}s
          </span>
          <span className="text-slate-600">·</span>
          <span
            className={`font-bold ${
              local.observationEmpowered ? 'text-violet-200' : 'text-slate-400'
            }`}
          >
            {local.observationEmpowered ? '強化弾 32 DMG READY' : '強化弾 使用済み'}
          </span>
          {!touchMode && (
            <>
              <span className="text-slate-600">·</span>
              <span className="text-[11px] text-slate-400">右クリック再入力で解除</span>
            </>
          )}
        </div>
      )}

      {/* キルログ */}
      {hud.killFeed.length > 0 && (
        <div className="fixed top-18 right-5 flex flex-col items-end gap-1.5 pointer-events-none">
          {hud.killFeed.map((k) => (
            <div
              key={k.id}
              className="bg-slate-950/75 border border-slate-700/50 px-3 py-1 rounded text-xs font-medium text-slate-100"
            >
              <span style={{ color: k.color }}>{k.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* トレーニング専用バー */}
      {hud.mode === 'training' && (
        <div
          data-allow-click
          className="pointer-events-auto fixed top-16 left-5 flex flex-wrap items-center gap-2 max-w-[460px] bg-slate-950/80 border border-slate-700/60 p-2 rounded-lg"
        >
          <button
            type="button"
            data-allow-click
            onClick={onToggleNoCooldown}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
              hud.trainingNoCooldown
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {hud.trainingNoCooldown ? 'クールダウン無効: ON' : 'クールダウン無効: OFF'}
          </button>
          <select
            data-allow-click
            aria-label="試用武器を選択"
            value={local?.weaponId ?? 'rocket'}
            onChange={(e) => onTrainingWeaponChange?.(e.target.value as WeaponId)}
            className="bg-slate-900 border border-slate-600 rounded px-2 py-1 text-base md:text-xs text-slate-100 cursor-pointer"
          >
            {WEAPON_LIST.map((w) => (
              <option key={w.id} value={w.id}>
                {w.index}. {w.japaneseName}（{w.name}）
              </option>
            ))}
          </select>
        </div>
      )}

      {/* チュートリアル進行カード */}
      {hud.mode === 'tutorial' && hud.tutorial && (
        <div className="fixed top-16 left-4 sm:left-5 max-w-[290px] bg-slate-950/85 border border-sky-400/50 rounded-xl p-3.5 text-xs pointer-events-none shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="font-display font-bold text-sky-300">
              {hud.tutorial.allDone ? 'チュートリアル完了！' : 'チュートリアル'}
            </span>
            <span className="font-mono text-slate-400 tabular-nums">
              {hud.tutorial.completedIds.length} / {TUTORIAL_STEPS.length}
            </span>
          </div>
          <div className="space-y-1.5">
            {TUTORIAL_STEPS.map((st, idx) => {
              const done = hud.tutorial!.completedIds.includes(st.id);
              const active = !hud.tutorial!.allDone && idx === hud.tutorial!.stepIndex;
              return (
                <div
                  key={st.id}
                  className={`flex items-start gap-2 leading-snug ${
                    done
                      ? 'text-emerald-300/90'
                      : active
                        ? 'text-white font-semibold'
                        : 'text-slate-500'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
                  ) : (
                    <Circle className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${active ? 'text-sky-400' : 'text-slate-600'}`} />
                  )}
                  <div>
                    <div>{st.title}</div>
                    {active && (
                      <div className="text-[11px] font-normal text-sky-200/90 mt-0.5">{st.hint}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 照準下天体マテリアル表示 & バフ表示 */}
      {hud.inspectedMaterial && (
        <div className="fixed left-5 bottom-28 sm:bottom-28 pointer-events-none flex items-center gap-2 rounded-lg border border-slate-700/70 bg-slate-950/78 px-2.5 py-1 text-[11px]">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: hud.inspectedMaterial.color }}
          />
          <span className="font-bold text-slate-100">{hud.inspectedMaterial.name}</span>
          <span className="font-mono text-slate-400 tabular-nums">
            HP {hud.inspectedMaterial.hp}/{hud.inspectedMaterial.maxHp}
          </span>
        </div>
      )}

      {/* 下部HUD */}
      {local && (
        <div
          className={`flex items-end gap-4 ${
            touchMode ? 'justify-center pb-1' : 'justify-between'
          }`}
        >
          <div
            className={`bg-slate-950/78 border border-slate-700/60 rounded-lg ${
              touchMode
                ? 'px-3.5 py-2 min-w-[200px] sm:min-w-[240px]'
                : 'px-4 py-3 min-w-[240px] sm:min-w-[290px]'
            }`}
          >
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-xs font-medium text-slate-300">HP</span>
              <span className="font-mono text-sm font-bold tabular-nums text-white">
                {local.hp} / {local.maxHp}
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-800 rounded-sm overflow-hidden mb-2.5">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${Math.max(0, (local.hp / local.maxHp) * 100)}%`,
                  backgroundColor: local.hp > 40 ? local.color : '#FB7185',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-xs gap-3">
              <div className="flex items-center gap-1.5">
                {local.moveState === 'ORBITING' ? (
                  <Orbit
                    className={`w-3.5 h-3.5 ${local.orbitAnchorWarning ? 'text-rose-400' : 'text-cyan-300'}`}
                  />
                ) : (
                  <Magnet
                    className={`w-3.5 h-3.5 ${local.adhesionOn ? 'text-sky-400' : 'text-slate-500'}`}
                  />
                )}
                <span
                  className={
                    local.moveState === 'ORBITING'
                      ? local.orbitAnchorWarning
                        ? 'text-rose-300 font-semibold'
                        : 'text-cyan-300 font-semibold'
                      : local.adhesionOn
                        ? 'text-sky-300 font-semibold'
                        : 'text-slate-400'
                  }
                >
                  {hud.zeroGravityOverride
                    ? '無重力フィールド'
                    : local.moveState === 'ORBITING'
                      ? local.orbitAnchorWarning
                        ? '軌道中（崩壊注意）'
                        : '軌道移動中'
                      : local.adhesionOn
                        ? '重力吸着 ON'
                        : '無重力 / 吸着 OFF'}
                </span>
              </div>
              <span className="font-mono tabular-nums text-slate-300">
                {local.moveState === 'ORBITING' ? `${local.orbitSpeed} u/s` : `${local.speed} u/s`}
              </span>
            </div>

            {/* 補給バフ・シールド・緊急噴射状態 */}
            {(local.shieldActive ||
              local.observationActive ||
              local.ragdoll ||
              (local.buffs && local.buffs.length > 0)) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                {local.shieldActive && (
                  <span className="rounded bg-amber-400/20 border border-amber-300/70 px-1.5 py-0.5 text-amber-200">
                    SHIELD
                  </span>
                )}
                {local.observationActive && (
                  <span className="rounded bg-violet-400/20 border border-violet-300/70 px-1.5 py-0.5 text-violet-200">
                    観測中
                  </span>
                )}
                {local.ragdoll && (
                  <span className="rounded bg-cyan-400/20 border border-cyan-300/70 px-1.5 py-0.5 text-cyan-200">
                    {(local.emergencyThrusterCooldown ?? 0) > 0.1
                      ? `緊急噴射 ${(local.emergencyThrusterCooldown ?? 0).toFixed(1)}s`
                      : 'G掴み / Space噴射'}
                  </span>
                )}
                {local.buffs?.map((b) => {
                  const meta = SUPPLY_ITEMS[b.type];
                  return (
                    <span
                      key={b.type}
                      className="rounded border px-1.5 py-0.5 font-mono tabular-nums"
                      style={{
                        borderColor: `${meta?.color ?? '#38BDF8'}88`,
                        backgroundColor: `${meta?.color ?? '#38BDF8'}22`,
                        color: meta?.color ?? '#BAE6FD',
                      }}
                    >
                      {meta?.japaneseName ?? b.type} {Math.ceil(b.remaining)}s
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {!touchMode && (
            <div className="hidden sm:flex items-center gap-3.5 bg-slate-950/78 border border-slate-700/60 px-4 py-2.5 rounded-lg">
            <WeaponArtwork weaponId={local.weaponId} className="w-16 h-10" />
            <div className="min-w-[155px]">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-display font-bold text-sm text-white">
                  {weapon.japaneseName}
                </span>
                {local.weaponId === 'solar' && (
                  <span className="font-mono text-[11px] text-amber-300">
                    熱量 {local.solarHeat}/3
                  </span>
                )}
                {local.weaponId === 'telescope' && (local.observationTimer ?? 0) > 0 && (
                  <span className="font-mono text-[11px] text-indigo-300">
                    {local.observationEmpowered ? '強化32' : '観測中'}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span className="flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-400" />
                  {weapon.skillName}
                </span>
                <span className="font-mono tabular-nums text-slate-200">
                  {local.skillCooldown > 0.05 ? `${local.skillCooldown.toFixed(1)}秒` : '使用可'}
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${skillPct}%`,
                    backgroundColor: local.skillCooldown > 0.05 ? '#F59E0B' : weapon.accent,
                  }}
                />
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      {/* Tabスコアボード */}
      {showScoreboard && (
        <div className="fixed inset-0 bg-slate-950/65 flex items-center justify-center p-6 pointer-events-none">
          <div className="w-full max-w-xl bg-[#0c1220] border border-slate-700 rounded-xl p-5">
            <h2 className="font-display font-bold text-lg text-white mb-4">スコアボード</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-400 border-b border-slate-800">
                  <th className="py-2 font-medium">順位</th>
                  <th className="py-2 font-medium">プレイヤー</th>
                  <th className="py-2 font-medium">武器</th>
                  <th className="py-2 font-medium text-right">撃破</th>
                  <th className="py-2 font-medium text-right">被撃破</th>
                  <th className="py-2 font-medium text-right">与ダメ</th>
                </tr>
              </thead>
              <tbody>
                {[...hud.players]
                  .sort((a, b) => (rankMap.get(a.id) ?? 99) - (rankMap.get(b.id) ?? 99))
                  .map((p) => (
                    <tr
                      key={p.id}
                      className={`border-b border-slate-800/70 ${
                        p.id === hud.localId ? 'text-white bg-slate-800/35' : 'text-slate-300'
                      }`}
                    >
                      <td className="py-2 font-mono tabular-nums">{rankMap.get(p.id)}</td>
                      <td className="py-2 font-medium">
                        <span style={{ color: p.color }}>{p.name}</span>
                        {p.isCpu && <span className="text-xs text-slate-500 ml-1.5">CPU</span>}
                      </td>
                      <td className="py-2 text-xs text-slate-300">
                        {WEAPONS_BY_ID[p.weaponId].japaneseName}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">{p.kos}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{p.deaths}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{p.damageDealt}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
