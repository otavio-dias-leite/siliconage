import type { AbilityId, ItemDef } from '../game/types';

export function HeroPortraitSvg() {
  return (
    <svg viewBox="0 0 32 32" className="w-full h-full pixelated" shapeRendering="crispEdges">
      <rect width="32" height="32" fill="#171022" />
      {/* Background crimson moon glow */}
      <rect x="2" y="2" width="28" height="28" fill="#28142b" />
      <rect x="4" y="4" width="24" height="10" fill="#47162b" />
      {/* Crimson cloak shoulders */}
      <rect x="4" y="24" width="24" height="8" fill="#881427" />
      <rect x="6" y="22" width="20" height="4" fill="#a81d34" />
      <rect x="11" y="24" width="10" height="8" fill="#1c1826" />
      <rect x="15" y="25" width="2" height="6" fill="#22d3ee" />
      {/* Neck & face */}
      <rect x="13" y="20" width="6" height="4" fill="#c79a82" />
      <rect x="10" y="10" width="12" height="11" fill="#e2bda7" />
      <rect x="10" y="18" width="12" height="3" fill="#cfa28a" />
      {/* Sharp anime-pixel eyes */}
      <rect x="12" y="15" width="3" height="2" fill="#160d1c" />
      <rect x="17" y="15" width="3" height="2" fill="#160d1c" />
      <rect x="13" y="15" width="1" height="1" fill="#ef4444" />
      <rect x="18" y="15" width="1" height="1" fill="#ef4444" />
      {/* Spiky dark hair */}
      <rect x="9" y="6" width="14" height="6" fill="#110c18" />
      <rect x="8" y="8" width="3" height="10" fill="#110c18" />
      <rect x="21" y="8" width="3" height="10" fill="#110c18" />
      <rect x="11" y="4" width="4" height="3" fill="#110c18" />
      <rect x="16" y="3" width="5" height="4" fill="#110c18" />
      <rect x="11" y="11" width="3" height="3" fill="#110c18" />
      <rect x="15" y="11" width="2" height="4" fill="#110c18" />
      <rect x="19" y="11" width="3" height="3" fill="#110c18" />
      {/* Hair highlight */}
      <rect x="12" y="7" width="3" height="1" fill="#3a2f4d" />
      <rect x="17" y="6" width="3" height="1" fill="#3a2f4d" />
    </svg>
  );
}

export function AbilityIconSvg({ id }: { id: AbilityId }) {
  switch (id) {
    case 'enxame':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <path d="M3 19L19 3L21 5L5 21Z" fill="#ef4444" stroke="#09050e" strokeWidth="1.2" />
          <path d="M5 17L17 5" stroke="#fecdd3" strokeWidth="1.4" />
          <circle cx="7" cy="7" r="1.6" fill="#22d3ee" />
          <circle cx="17" cy="15" r="1.5" fill="#22d3ee" />
          <circle cx="13" cy="18" r="1.2" fill="#f43f5e" />
        </svg>
      );
    case 'ruptura':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <circle cx="12" cy="12" r="8.5" fill="#3b0764" stroke="#a855f7" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="5" fill="#09050e" stroke="#e879f9" strokeWidth="1.4" />
          <path d="M12 2V5M12 19V22M2 12H5M19 12H22" stroke="#c084fc" strokeWidth="1.6" />
        </svg>
      );
    case 'escudo':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <path
            d="M12 2.5L20 6V12.5C20 17 16.5 20.3 12 22C7.5 20.3 4 17 4 12.5V6L12 2.5Z"
            fill="#0c2d3e"
            stroke="#22d3ee"
            strokeWidth="1.7"
          />
          <path d="M12 6.5L16.5 8.5V12.5C16.5 15.2 14.5 17.4 12 18.6" stroke="#67e8f9" strokeWidth="1.3" fill="none" />
        </svg>
      );
    case 'distorcao':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <polygon points="12,3 21,12 12,21 3,12" fill="#3b0a16" stroke="#f43f5e" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="5" fill="none" stroke="#fda4af" strokeWidth="1.3" />
          <path d="M12 6L16 12L12 18L8 12Z" fill="#ef4444" />
        </svg>
      );
    case 'sobrecarga':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <path d="M13 2L4 14H11L10 22L20 10H13L13 2Z" fill="#f59e0b" stroke="#09050e" strokeWidth="1.2" />
          <path d="M12.5 5.5L8 12.5H12.5L11.8 18" stroke="#fef08a" strokeWidth="1.2" fill="none" />
        </svg>
      );
    case 'reconstrucao':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <circle cx="12" cy="12" r="8.5" fill="#062c22" stroke="#10b981" strokeWidth="1.6" />
          <path d="M10 6H14V10H18V14H14V18H10V14H6V10H10V6Z" fill="#34d399" />
        </svg>
      );
  }
}

export function ItemIconSvg({ icon }: { icon: ItemDef['icon'] }) {
  switch (icon) {
    case 'hp_potion':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect x="9.5" y="3" width="5" height="3" fill="#a8a29e" stroke="#09050e" strokeWidth="1" />
          <path d="M9 6H15L18 12V18.5C18 20 16.5 21 15 21H9C7.5 21 6 20 6 18.5V12L9 6Z" fill="#be123c" stroke="#09050e" strokeWidth="1.3" />
          <path d="M8.5 13H15.5V18.5H8.5Z" fill="#f43f5e" />
          <rect x="9" y="13.5" width="2" height="3.5" fill="#fda4af" />
        </svg>
      );
    case 'mp_potion':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect x="9.5" y="3" width="5" height="3" fill="#a8a29e" stroke="#09050e" strokeWidth="1" />
          <path d="M9 6H15L18 12V18.5C18 20 16.5 21 15 21H9C7.5 21 6 20 6 18.5V12L9 6Z" fill="#1d4ed8" stroke="#09050e" strokeWidth="1.3" />
          <path d="M8.5 13H15.5V18.5H8.5Z" fill="#38bdf8" />
          <rect x="9" y="13.5" width="2" height="3.5" fill="#bae6fd" />
        </svg>
      );
    case 'nano_shard':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <polygon points="12,2 18,9 15,21 9,21 6,9" fill="#7e22ce" stroke="#09050e" strokeWidth="1.3" />
          <polygon points="12,4 15.5,9.5 13.5,19 10.5,19 8.5,9.5" fill="#c084fc" />
          <polygon points="12,6 13.5,10 12,16 10.5,10" fill="#f5d0fe" />
        </svg>
      );
    case 'key':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <circle cx="8" cy="8.5" r="4.2" fill="none" stroke="#d6d3d1" strokeWidth="2.2" />
          <path d="M11.2 11.5L19.5 19.5M16.5 16.5L19 14M14 14L16.5 11.5" stroke="#e7e5e4" strokeWidth="2.2" strokeLinecap="square" />
        </svg>
      );
    case 'sword':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <path d="M18 3L21 3L21 6L10 17L7 14L18 3Z" fill="#cbd5e1" stroke="#09050e" strokeWidth="1.2" />
          <path d="M5 13L11 19" stroke="#22d3ee" strokeWidth="2" />
          <path d="M3 21L7.5 16.5" stroke="#a8a29e" strokeWidth="2.4" />
        </svg>
      );
    case 'armor':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <path d="M6 4L12 2L18 4L20 10L17 21H7L4 10L6 4Z" fill="#334155" stroke="#09050e" strokeWidth="1.3" />
          <path d="M12 5V19" stroke="#ef4444" strokeWidth="1.8" />
        </svg>
      );
    case 'relic':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <circle cx="12" cy="12" r="7.5" fill="#1e1b4b" stroke="#f59e0b" strokeWidth="1.8" />
          <polygon points="12,5 15,12 12,19 9,12" fill="#22d3ee" />
        </svg>
      );
  }
}
