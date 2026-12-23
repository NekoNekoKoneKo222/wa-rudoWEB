import { WeaponId } from '../../shared/types';
import { WEAPONS } from '../../shared/weapons';

export function WeaponIcon({ id, className = 'w-10 h-10' }: { id: WeaponId; className?: string }) {
  const color = WEAPONS[id].color;
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {id === 'chalk_sword' && (
        <g transform="rotate(-35 32 32)">
          <rect x="27" y="8" width="10" height="36" fill={color} stroke="#F2F0E6" strokeWidth="2" />
          <polygon points="27,8 32,2 37,8" fill={color} />
          <line x1="18" y1="44" x2="46" y2="44" stroke="#F7D560" strokeWidth="4" />
          <line x1="32" y1="44" x2="32" y2="57" stroke="#DF955B" strokeWidth="5" />
        </g>
      )}
      {id === 'ruler_blade' && (
        <g transform="rotate(-38 32 32)">
          <rect x="24" y="6" width="16" height="52" rx="1" fill="#F7D560" stroke="#5C3E24" strokeWidth="2.5" />
          <path d="M24 14h6M24 22h5M24 30h7M24 38h5M24 46h6" stroke="#5C3E24" strokeWidth="2" />
        </g>
      )}
      {id === 'chalk_sling' && (
        <g>
          <path d="M32 54V34M32 34L17 14M32 34L47 14" stroke={color} strokeWidth="5" />
          <path d="M17 16L32 28L47 16" stroke="#F2F0E6" strokeWidth="2.5" />
          <circle cx="32" cy="28" r="5" fill="#F2F0E6" />
        </g>
      )}
      {id === 'giant_eraser' && (
        <g transform="rotate(-18 32 32)">
          <rect x="12" y="16" width="40" height="30" rx="2" fill="#383A40" stroke="#F2F0E6" strokeWidth="2.5" />
          <rect x="12" y="32" width="40" height="14" fill="#DF955B" stroke="#F2F0E6" strokeWidth="2" />
          <line x1="18" y1="24" x2="46" y2="24" stroke="rgba(242,240,230,0.45)" strokeWidth="2" />
        </g>
      )}
      {id === 'chalk_launcher' && (
        <g transform="rotate(-15 32 32)">
          <rect x="8" y="22" width="42" height="20" rx="3" fill="#4D665B" stroke={color} strokeWidth="3" />
          <rect x="46" y="26" width="12" height="12" fill="#F2F0E6" />
          <line x1="20" y1="42" x2="15" y2="54" stroke="#F2F0E6" strokeWidth="4" />
        </g>
      )}
      {id === 'compass' && (
        <g>
          <circle cx="32" cy="14" r="6" fill="#F2F0E6" stroke={color} strokeWidth="2.5" />
          <line x1="29" y1="20" x2="18" y2="54" stroke={color} strokeWidth="4" />
          <line x1="35" y1="20" x2="46" y2="54" stroke={color} strokeWidth="4" />
          <path d="M23 38H41" stroke="#F2F0E6" strokeWidth="2.5" />
        </g>
      )}
      {id === 'protractor' && (
        <g>
          <path d="M10 44 A22 22 0 0 1 54 44 Z" fill="rgba(199,150,234,0.28)" stroke={color} strokeWidth="3" />
          <path d="M20 44 A12 12 0 0 1 44 44" stroke="#F2F0E6" strokeWidth="2" />
          <line x1="32" y1="22" x2="32" y2="29" stroke="#F2F0E6" strokeWidth="2" />
        </g>
      )}
      {id === 'eraser_hammer' && (
        <g transform="rotate(-24 32 32)">
          <line x1="32" y1="24" x2="32" y2="56" stroke="#C99B6D" strokeWidth="5.5" />
          <rect x="13" y="10" width="38" height="20" rx="2" fill="#383A40" stroke="#F2F0E6" strokeWidth="2.5" />
          <rect x="13" y="10" width="38" height="8" fill="#E09F7D" />
        </g>
      )}
      {id === 'red_wand' && (
        <g transform="rotate(-35 32 32)">
          <line x1="32" y1="20" x2="32" y2="56" stroke="#D99E6C" strokeWidth="4.5" />
          <circle cx="32" cy="14" r="9" fill="#EF6F6C" stroke="#FFF1CC" strokeWidth="2" />
          <path d="M24 8l-3-3M40 8l3-3M32 3v-2" stroke="#F7D560" strokeWidth="2" />
        </g>
      )}
      {id === 'blue_bow' && (
        <g>
          <path d="M22 10 Q52 32 22 54" stroke={color} strokeWidth="4" />
          <line x1="22" y1="10" x2="22" y2="54" stroke="#F2F0E6" strokeWidth="2" />
          <line x1="12" y1="32" x2="50" y2="32" stroke="#F2F0E6" strokeWidth="3" />
          <path d="M43 26L52 32L43 38" stroke="#6BC5E8" strokeWidth="3" />
        </g>
      )}
      {id === 'marker_gun' && (
        <g>
          <rect x="12" y="20" width="34" height="16" rx="2" fill={color} stroke="#F2F0E6" strokeWidth="2.5" />
          <rect x="46" y="24" width="10" height="8" fill="#F2F0E6" />
          <rect x="18" y="36" width="10" height="16" fill="#F2F0E6" />
        </g>
      )}
      {id === 'notebook' && (
        <g>
          <rect x="16" y="10" width="32" height="44" rx="2" fill="#F5E6C4" stroke="#4B6B5C" strokeWidth="2.5" />
          <line x1="22" y1="20" x2="42" y2="20" stroke="#4B6B5C" strokeWidth="2" />
          <line x1="22" y1="28" x2="42" y2="28" stroke="#4B6B5C" strokeWidth="2" />
          <line x1="22" y1="36" x2="36" y2="36" stroke="#4B6B5C" strokeWidth="2" />
          <path d="M38 42l14-6-6 14-2-6-6-2z" fill="#F2F0E6" stroke="#315444" strokeWidth="1.5" />
        </g>
      )}
    </svg>
  );
}
