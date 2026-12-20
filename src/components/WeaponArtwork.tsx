import { WeaponId } from '../game/types';
import { WEAPONS_BY_ID } from '../game/weapons';

interface Props {
  weaponId: WeaponId;
  className?: string;
}

/** Crisp procedural comic-vector SVG illustrations for all 14 weapons. */
export function WeaponArtwork({ weaponId, className = 'w-20 h-12' }: Props) {
  const w = WEAPONS_BY_ID[weaponId];

  return (
    <svg
      viewBox="0 0 120 72"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={w.name}
    >
      {weaponId === 'rocket' && (
        <g>
          <path d="M10 36 L26 26 L26 46 Z" fill="#FDE047" opacity="0.9" />
          <path d="M2 36 L19 30 L19 42 Z" fill="#F97316" />
          <rect x="24" y="21" width="60" height="30" rx="8" fill="#334155" stroke="#0F172A" strokeWidth="4" />
          <rect x="36" y="21" width="14" height="30" fill="#475569" />
          <path d="M84 21 L108 36 L84 51 Z" fill={w.accent} stroke="#0F172A" strokeWidth="4" strokeLinejoin="round" />
          <circle cx="62" cy="36" r="5" fill="#FDE047" />
        </g>
      )}
      {weaponId === 'blackhole' && (
        <g>
          <circle cx="72" cy="36" r="24" stroke={w.accent} strokeWidth="3" strokeDasharray="10 7" opacity="0.7" />
          <circle cx="72" cy="36" r="17" fill="#090717" stroke={w.accent} strokeWidth="4" />
          <circle cx="72" cy="36" r="8" fill="#020107" />
          <rect x="14" y="28" width="42" height="16" rx="5" fill="#312E81" stroke="#0F172A" strokeWidth="4" />
          <rect x="22" y="32" width="18" height="4" rx="2" fill="#C4B5FD" />
        </g>
      )}
      {weaponId === 'solar' && (
        <g>
          <circle cx="76" cy="36" r="22" fill="#F97316" opacity="0.22" />
          <path
            d="M76 12 L82 26 L98 24 L86 36 L98 48 L82 46 L76 60 L70 46 L54 48 L66 36 L54 24 L70 26 Z"
            fill={w.accent}
            stroke="#0F172A"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <circle cx="76" cy="36" r="9" fill="#FEF08A" />
          <rect x="14" y="28" width="46" height="16" rx="5" fill="#475569" stroke="#0F172A" strokeWidth="4" />
        </g>
      )}
      {weaponId === 'crescent' && (
        <g>
          <path
            d="M44 10 C82 10 98 30 98 36 C98 42 82 62 44 62 C64 52 72 44 72 36 C72 28 64 20 44 10 Z"
            fill={w.accent}
            stroke="#0F172A"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path
            d="M52 17 C74 19 84 30 84 36"
            stroke="#FEF9C3"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="30" cy="36" r="4" fill="#FDE047" opacity="0.7" />
          <circle cx="18" cy="36" r="2.5" fill="#FDE047" opacity="0.4" />
        </g>
      )}
      {weaponId === 'meteor' && (
        <g>
          <rect x="14" y="31" width="58" height="10" rx="3" fill="#64748B" stroke="#0F172A" strokeWidth="3.5" />
          <polygon
            points="66,12 100,16 106,36 96,58 66,56 58,36"
            fill="#451A1E"
            stroke={w.accent}
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path d="M74 26 L88 34 L76 46" stroke="#FDBA74" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      {weaponId === 'satellite' && (
        <g>
          <rect x="16" y="24" width="28" height="24" rx="3" fill="#0F766E" stroke="#0F172A" strokeWidth="3.5" />
          <rect x="76" y="24" width="28" height="24" rx="3" fill="#0F766E" stroke="#0F172A" strokeWidth="3.5" />
          <line x1="30" y1="24" x2="30" y2="48" stroke="#34D399" strokeWidth="2" />
          <line x1="90" y1="24" x2="90" y2="48" stroke="#34D399" strokeWidth="2" />
          <rect x="44" y="20" width="32" height="32" rx="7" fill={w.accent} stroke="#0F172A" strokeWidth="4" />
          <circle cx="60" cy="36" r="7" fill="#0F172A" />
          <circle cx="60" cy="36" r="3" fill="#A7F3D0" />
        </g>
      )}
      {weaponId === 'wormhole' && (
        <g>
          <ellipse cx="42" cy="36" rx="18" ry="25" fill="#1E1B4B" stroke="#F472B6" strokeWidth="4.5" />
          <ellipse cx="42" cy="36" rx="9" ry="15" stroke="#FBCFE8" strokeWidth="2.5" strokeDasharray="6 4" />
          <ellipse cx="82" cy="36" rx="18" ry="25" fill="#0C4A6E" stroke="#38BDF8" strokeWidth="4.5" />
          <ellipse cx="82" cy="36" rx="9" ry="15" stroke="#E0F2FE" strokeWidth="2.5" strokeDasharray="6 4" />
          <path d="M52 36 L72 36" stroke="#FFFFFF" strokeWidth="3" strokeDasharray="4 4" />
        </g>
      )}
      {weaponId === 'comet' && (
        <g>
          <path d="M10 36 L58 22 L58 50 Z" fill="#38BDF8" opacity="0.35" />
          <path d="M26 36 L68 25 L68 47 Z" fill="#7DD3FC" opacity="0.65" />
          <polygon
            points="66,14 108,36 66,58 52,36"
            fill={w.accent}
            stroke="#0F172A"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <polygon points="70,25 94,36 70,47 62,36" fill="#E0F2FE" />
        </g>
      )}
      {weaponId === 'space_bat' && (
        <g>
          <path d="M22 50 L88 18" stroke="#0F172A" strokeWidth="18" strokeLinecap="round" />
          <path d="M22 50 L46 38" stroke="#E2E8F0" strokeWidth="8" strokeLinecap="round" />
          <path d="M46 38 L88 18" stroke={w.accent} strokeWidth="13" strokeLinecap="round" />
          <path d="M62 24 L84 14" stroke="#FEF9C3" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="96" cy="44" r="7" fill="#FB923C" stroke="#FDE047" strokeWidth="2.5" />
          <path d="M84 52 L92 47" stroke="#FACC15" strokeWidth="2.5" strokeDasharray="3 3" />
        </g>
      )}
      {weaponId === 'gravity_hand' && (
        <g>
          <circle cx="84" cy="36" r="18" stroke={w.accent} strokeWidth="2.5" strokeDasharray="7 5" opacity="0.7" />
          <circle cx="84" cy="36" r="8" fill="#C084FC" opacity="0.6" />
          <rect x="18" y="26" width="32" height="20" rx="6" fill="#4C1D95" stroke="#0F172A" strokeWidth="4" />
          <path d="M50 28 L66 19" stroke={w.accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M50 44 L66 53" stroke={w.accent} strokeWidth="5" strokeLinecap="round" />
          <line x1="56" y1="36" x2="76" y2="36" stroke="#E9D5FF" strokeWidth="3" strokeDasharray="4 4" />
        </g>
      )}
      {weaponId === 'orbit' && (
        <g>
          <ellipse cx="60" cy="36" rx="38" ry="20" stroke={w.accent} strokeWidth="3.5" strokeDasharray="10 6" />
          <circle cx="60" cy="36" r="12" fill="#334155" stroke="#94A3B8" strokeWidth="3.5" />
          <circle cx="96" cy="36" r="6.5" fill="#FDE047" stroke="#0F172A" strokeWidth="3" />
          <circle cx="25" cy="32" r="5" fill="#38BDF8" stroke="#0F172A" strokeWidth="2.5" />
        </g>
      )}
      {weaponId === 'splitter' && (
        <g>
          <polygon points="18,16 64,26 52,36 64,46 18,56" fill={w.accent} stroke="#0F172A" strokeWidth="4" strokeLinejoin="round" />
          <polygon points="72,18 98,28 80,36" fill="#FDBA74" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
          <polygon points="72,54 98,44 80,36" fill="#FB923C" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
          <line x1="58" y1="36" x2="104" y2="36" stroke="#FFF7ED" strokeWidth="2.5" strokeDasharray="4 4" />
        </g>
      )}
      {weaponId === 'white_hole' && (
        <g>
          <circle cx="72" cy="36" r="24" stroke="#BAE6FD" strokeWidth="3" strokeDasharray="8 6" opacity="0.8" />
          <circle cx="72" cy="36" r="16" fill="#FFFFFF" stroke={w.accent} strokeWidth="4" />
          <circle cx="72" cy="36" r="8" fill="#E0F2FE" />
          <rect x="16" y="28" width="40" height="16" rx="5" fill="#0C4A6E" stroke="#0F172A" strokeWidth="4" />
          <rect x="24" y="32" width="18" height="4" rx="2" fill="#BAE6FD" />
        </g>
      )}
      {weaponId === 'telescope' && (
        <g>
          {/* Glow aura around objective lens */}
          <circle cx="96" cy="36" r="19" fill="#818CF8" opacity="0.26" />
          {/* Rear eyepiece & dark navy mount */}
          <rect x="10" y="30" width="14" height="12" rx="3" fill="#0F172A" stroke="#0F172A" strokeWidth="3" />
          <rect x="22" y="24" width="54" height="24" rx="5" fill="#F8FAFC" stroke="#0F172A" strokeWidth="4" />
          {/* Navy underside stripe */}
          <rect x="24" y="38" width="50" height="8" rx="2" fill="#1E293B" />
          {/* Front dew shield */}
          <rect x="70" y="18" width="28" height="36" rx="5" fill="#1E293B" stroke="#0F172A" strokeWidth="4" />
          {/* Gold adjustment rings */}
          <rect x="34" y="22" width="6" height="28" rx="1.5" fill="#FACC15" stroke="#0F172A" strokeWidth="2" />
          <rect x="68" y="17" width="6" height="38" rx="1.5" fill="#FACC15" stroke="#0F172A" strokeWidth="2" />
          {/* Small star-shaped energy core */}
          <path d="M53 26 L55.5 32 L61.5 34.5 L55.5 37 L53 43 L50.5 37 L44.5 34.5 L50.5 32 Z" fill="#60A5FA" stroke="#E0F2FE" strokeWidth="1.5" />
          {/* Glowing blue-violet objective lens */}
          <ellipse cx="98" cy="36" rx="6" ry="15" fill="#818CF8" stroke="#E0F2FE" strokeWidth="2.5" />
          <ellipse cx="99" cy="32" rx="2.2" ry="6" fill="#FFFFFF" opacity="0.85" />
        </g>
      )}
    </svg>
  );
}
