import { Swords, Users, Palette, Settings, BookOpen, Trophy, Target } from 'lucide-react';
import { PlayerCustomization } from '../../shared/types';
import { WEAPONS } from '../../shared/weapons';
import { ELEMENTS } from '../../shared/elements';

interface TitleScreenProps {
  customization: PlayerCustomization;
  onPlayLocal: () => void;
  onPlayPractice: () => void;
  onOpenLobby: () => void;
  onOpenWeapons: () => void;
  onOpenCustomize: () => void;
  onOpenRecords: () => void;
  onOpenSettings: () => void;
  onOpenTutorial: () => void;
}

export function TitleScreen({
  customization,
  onPlayLocal,
  onPlayPractice,
  onOpenLobby,
  onOpenWeapons,
  onOpenCustomize,
  onOpenRecords,
  onOpenSettings,
  onOpenTutorial,
}: TitleScreenProps) {
  const weapon = WEAPONS[customization.weapon];
  const el1 = ELEMENTS[customization.elements[0]];
  const el2 = ELEMENTS[customization.elements[1]];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center px-6 py-8">
      {/* Subtle center vignette scrim so chalk logo pops over live duel */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(16,38,29,0.74) 0%, rgba(16,38,29,0.38) 58%, rgba(10,24,18,0.54) 100%)',
        }}
      />

      <div className="pointer-events-auto relative flex w-full max-w-2xl flex-col items-center text-center">
        {/* Hand-drawn chalk logo */}
        <h1
          className="chalk-title-shadow select-none leading-none tracking-wide text-[#F2F0E6]"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(3.2rem, 8.5vw, 6.2rem)',
            textWrap: 'balance',
          }}
        >
          BLACKBOARD <span className="text-[#F7D560]">BATTLE</span>
        </h1>

        <p className="mt-3 max-w-lg text-sm font-medium tracking-wide text-[#F2F0E6]/90 sm:text-base">
          チョークで戦い、地形を描き、黒板消しで相手の戦術を破壊せよ。
        </p>

        {/* Quiet inline loadout summary */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-[#F2F0E6]/75 sm:text-sm">
          <span style={{ color: customization.chalkColor }}>{customization.name}</span>
          <span aria-hidden="true">·</span>
          <span>{weapon.name}</span>
          <span aria-hidden="true">·</span>
          <span style={{ color: el1.color }}>{el1.name}</span>
          <span>/</span>
          <span style={{ color: el2.color }}>{el2.name}</span>
        </div>

        {/* Primary Play Actions */}
        <div className="mt-8 flex w-full max-w-md flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={onPlayLocal}
            className="chalk-btn-primary flex flex-1 cursor-pointer items-center justify-center gap-2.5 rounded-sm px-6 py-3.5 text-lg font-semibold whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <Swords className="h-5 w-5" />
            <span>PLAY (CPU戦)</span>
          </button>

          <button
            type="button"
            onClick={onOpenLobby}
            className="chalk-btn flex flex-1 cursor-pointer items-center justify-center gap-2.5 rounded-sm px-6 py-3.5 text-lg font-semibold whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <Users className="h-5 w-5" />
            <span>ONLINE対戦</span>
          </button>
        </div>

        {/* Secondary Menu Row */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenWeapons}
            className="chalk-btn flex cursor-pointer items-center gap-2 rounded-sm px-3.5 py-2 text-xs font-medium whitespace-nowrap sm:text-sm"
          >
            <Swords className="h-4 w-4 text-[#F7D560]" />
            <span>WEAPONS</span>
          </button>

          <button
            type="button"
            onClick={onOpenCustomize}
            className="chalk-btn flex cursor-pointer items-center gap-2 rounded-sm px-3.5 py-2 text-xs font-medium whitespace-nowrap sm:text-sm"
          >
            <Palette className="h-4 w-4 text-[#72CCF0]" />
            <span>CUSTOMIZE</span>
          </button>

          <button
            type="button"
            onClick={onOpenRecords}
            className="chalk-btn flex cursor-pointer items-center gap-2 rounded-sm px-3.5 py-2 text-xs font-medium whitespace-nowrap sm:text-sm"
          >
            <Trophy className="h-4 w-4 text-[#F7D560]" />
            <span>RECORDS</span>
          </button>

          <button
            type="button"
            onClick={onPlayPractice}
            className="chalk-btn flex cursor-pointer items-center gap-2 rounded-sm px-3.5 py-2 text-xs font-medium whitespace-nowrap sm:text-sm"
          >
            <Target className="h-4 w-4 text-[#88DE9D]" />
            <span>PRACTICE</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="chalk-btn flex cursor-pointer items-center gap-2 rounded-sm px-3.5 py-2 text-xs font-medium whitespace-nowrap sm:text-sm"
          >
            <Settings className="h-4 w-4 text-[#F2F0E6]/85" />
            <span>SETTINGS</span>
          </button>

          <button
            type="button"
            onClick={onOpenTutorial}
            className="chalk-btn flex cursor-pointer items-center gap-2 rounded-sm px-3.5 py-2 text-xs font-medium whitespace-nowrap sm:text-sm"
          >
            <BookOpen className="h-4 w-4 text-[#F2F0E6]/85" />
            <span>操作ガイド</span>
          </button>
        </div>
      </div>
    </div>
  );
}
