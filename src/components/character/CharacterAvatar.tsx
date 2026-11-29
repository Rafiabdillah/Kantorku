import React, { useId } from 'react';
import { CharacterId, CharacterExpression } from '../../types';

interface CharacterAvatarProps {
  id: CharacterId | 'player';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  expression?: CharacterExpression;
  speaking?: boolean;
  className?: string;
}

const PALETTES: Record<CharacterId | 'player', {
  skin: string; skinLight: string; hair: string; hairLight: string;
  shirt: string; shirtDark: string; collar: string; bg: string; bgDark: string; glasses: boolean;
}> = {
  sari: { skin: '#F3C6A5', skinLight: '#FFE2CB', hair: '#263445', hairLight: '#4B5D70', shirt: '#087F5B', shirtDark: '#045C43', collar: '#F8FAFC', bg: '#D1FAE5', bgDark: '#A7F3D0', glasses: true },
  dimas: { skin: '#F5C9A7', skinLight: '#FFE3C8', hair: '#7C2D12', hairLight: '#B45309', shirt: '#F59E0B', shirtDark: '#B45309', collar: '#FFFBEB', bg: '#FEF3C7', bgDark: '#FDE68A', glasses: false },
  maya: { skin: '#F8D5C8', skinLight: '#FFEDE5', hair: '#831843', hairLight: '#BE185D', shirt: '#E11D48', shirtDark: '#9F1239', collar: '#FFF1F2', bg: '#FFE4E6', bgDark: '#FECDD3', glasses: false },
  intan: { skin: '#F1C5A5', skinLight: '#FFE0C4', hair: '#1E1B4B', hairLight: '#4338CA', shirt: '#4F46E5', shirtDark: '#3730A3', collar: '#EEF2FF', bg: '#E0E7FF', bgDark: '#C7D2FE', glasses: true },
  reza: { skin: '#EFC3A3', skinLight: '#FFE0C5', hair: '#334155', hairLight: '#64748B', shirt: '#1D4ED8', shirtDark: '#1E3A8A', collar: '#EFF6FF', bg: '#DBEAFE', bgDark: '#BFDBFE', glasses: true },
  hendra: { skin: '#E5C8B4', skinLight: '#F8E5D6', hair: '#475569', hairLight: '#94A3B8', shirt: '#6B21A8', shirtDark: '#4C1D95', collar: '#F3E8FF', bg: '#E9D5FF', bgDark: '#D8B4FE', glasses: true },
  nadia: { skin: '#F7CFC1', skinLight: '#FFE8DE', hair: '#701A75', hairLight: '#A21CAF', shirt: '#C026D3', shirtDark: '#86198F', collar: '#FDF4FF', bg: '#FAE8FF', bgDark: '#F5D0FE', glasses: false },
  klien: { skin: '#F0C5A8', skinLight: '#FFE1C9', hair: '#3F3D56', hairLight: '#6B6685', shirt: '#047857', shirtDark: '#064E3B', collar: '#ECFDF5', bg: '#CCFBF1', bgDark: '#99F6E4', glasses: false },
  player: { skin: '#F2C6A6', skinLight: '#FFE2CA', hair: '#374151', hairLight: '#6B7280', shirt: '#2563EB', shirtDark: '#1E40AF', collar: '#DBEAFE', bg: '#DBEAFE', bgDark: '#93C5FD', glasses: false },
};

const HAIR_FRONT: Record<CharacterId | 'player', string> = {
  sari: 'M28 40 C27 23 38 17 50 17 C63 17 73 24 72 40 C66 32 61 27 50 27 C39 27 34 32 28 40 Z',
  dimas: 'M27 38 C28 22 39 17 51 17 C63 17 73 23 74 37 C67 29 62 25 55 25 C48 28 39 25 35 29 Z',
  maya: 'M27 42 C25 23 36 16 50 16 C65 16 76 24 74 43 C66 33 61 25 49 25 C37 25 33 34 27 42 Z',
  intan: 'M27 40 C27 22 38 17 50 17 C63 17 73 23 73 40 C65 31 60 25 49 25 C39 25 33 32 27 40 Z',
  reza: 'M27 38 C29 23 40 18 52 18 C65 18 73 25 73 38 C65 30 58 25 48 26 C40 28 33 32 27 38 Z',
  hendra: 'M27 38 C29 23 40 18 52 18 C65 18 73 25 73 38 C65 30 58 25 48 26 C40 28 33 32 27 38 Z',
  nadia: 'M26 43 C24 23 36 16 50 16 C65 16 77 24 75 44 C67 33 61 25 49 25 C37 25 33 34 26 43 Z',
  klien: 'M28 39 C28 24 38 19 50 19 C62 19 72 25 72 39 C64 31 59 27 49 27 C39 27 34 32 28 39 Z',
  player: 'M28 37 C30 22 40 18 51 18 C64 18 73 24 72 38 C64 29 57 25 48 26 C40 28 34 32 28 37 Z',
};

export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  id,
  size = 'md',
  expression = 'normal',
  speaking = false,
  className = '',
}) => {
  const sizeMap = { sm: 'w-8 h-8', md: 'w-12 h-12', lg: 'w-16 h-16', xl: 'w-24 h-24' };
  const colors = PALETTES[id];
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bgId = `avatar-bg-${uid}`;
  const skinId = `avatar-skin-${uid}`;
  const shirtId = `avatar-shirt-${uid}`;
  const hairId = `avatar-hair-${uid}`;
  const shadowId = `avatar-shadow-${uid}`;
  const hasLongHair = id === 'maya' || id === 'nadia';
  const hasBobHair = id === 'sari' || id === 'intan';
  const isBlazer = ['sari', 'intan', 'reza', 'hendra', 'klien'].includes(id);
  const hasTie = ['sari', 'intan', 'reza', 'hendra'].includes(id);

  return (
    <div
      aria-hidden="true"
      data-speaking={speaking || undefined}
      className={`character-avatar relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[30%] border border-white/70 bg-slate-100 shadow-md shadow-slate-900/10 dark:border-slate-700 ${sizeMap[size]} ${
        speaking ? 'ring-2 ring-emerald-400/80 ring-offset-2 ring-offset-white dark:ring-offset-slate-900' : ''
      } ${className}`}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" focusable="false">
        <defs>
          <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={colors.bg} />
            <stop offset="100%" stopColor={colors.bgDark} />
          </linearGradient>
          <radialGradient id={skinId} cx="38%" cy="28%" r="75%">
            <stop offset="0%" stopColor={colors.skinLight} />
            <stop offset="72%" stopColor={colors.skin} />
            <stop offset="100%" stopColor={colors.skin} />
          </radialGradient>
          <linearGradient id={shirtId} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor={colors.shirt} />
            <stop offset="100%" stopColor={colors.shirtDark} />
          </linearGradient>
          <linearGradient id={hairId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={colors.hairLight} />
            <stop offset="48%" stopColor={colors.hair} />
            <stop offset="100%" stopColor={colors.hair} />
          </linearGradient>
          <filter id={shadowId} x="-30%" y="-30%" width="160%" height="170%">
            <feDropShadow dx="0" dy="1.6" stdDeviation="1.4" floodColor="#0F172A" floodOpacity="0.18" />
          </filter>
        </defs>

        <rect width="100" height="100" fill={`url(#${bgId})`} />
        <circle cx="78" cy="18" r="24" fill="#FFFFFF" opacity="0.22" />
        <circle cx="18" cy="84" r="28" fill="#FFFFFF" opacity="0.14" />

        <g className="character-avatar-breathe" filter={`url(#${shadowId})`}>
          {hasLongHair && (
            <path d="M25 42 C22 19 36 14 50 14 C65 14 79 21 76 44 C80 59 74 70 70 71 C69 57 67 34 50 31 C33 34 31 57 30 71 C25 70 21 58 25 42 Z" fill={`url(#${hairId})`} />
          )}
          {hasBobHair && (
            <path d="M26 42 C24 20 36 15 50 15 C65 15 77 22 74 44 L72 60 C67 62 64 58 64 51 L64 36 C51 32 38 33 36 37 L36 52 C36 59 32 62 28 59 Z" fill={`url(#${hairId})`} />
          )}
          {id === 'klien' && <circle cx="50" cy="15" r="10" fill={`url(#${hairId})`} />}

          <path d="M17 100 C18 79 31 70 50 70 C69 70 82 79 83 100 Z" fill={`url(#${shirtId})`} />
          <path d="M42 69 L50 78 L58 69 Z" fill={colors.collar} />
          {isBlazer && (
            <>
              <path d="M42 69 L33 73 L42 91 L50 78 Z" fill={colors.shirtDark} opacity="0.88" />
              <path d="M58 69 L67 73 L58 91 L50 78 Z" fill={colors.shirtDark} opacity="0.88" />
              <path d="M50 78 L50 100" stroke="#FFFFFF" strokeOpacity="0.16" />
            </>
          )}
          {hasTie && (
            <>
              <path d="M47 77 L53 77 L55 82 L50 86 L45 82 Z" fill="#991B1B" />
              <path d="M50 85 L54 91 L51 98 L48 98 L46 91 Z" fill="#B91C1C" />
            </>
          )}
          {!isBlazer && !hasTie && id !== 'dimas' && (
            <path d="M43 76 Q50 84 57 76" fill="none" stroke="#FDE68A" strokeWidth="1.4" strokeLinecap="round" />
          )}

          <path d="M43 56 H57 V70 Q50 76 43 70 Z" fill={colors.skin} />
          <path d="M43 59 Q50 65 57 59 V64 Q50 70 43 64 Z" fill="#92400E" opacity="0.12" />
          <ellipse cx="28.5" cy="43" rx="4.2" ry="6.2" fill={colors.skin} />
          <ellipse cx="71.5" cy="43" rx="4.2" ry="6.2" fill={colors.skin} />
          <path d="M29 38 C29 25 38 18 50 18 C62 18 71 25 71 38 L69 50 C67 60 60 65 50 65 C40 65 33 60 31 50 Z" fill={`url(#${skinId})`} />
          <path d={HAIR_FRONT[id]} fill={`url(#${hairId})`} />
          {(id === 'maya' || id === 'nadia') && (
            <path d="M29 36 C33 27 38 22 45 21" fill="none" stroke={colors.hairLight} strokeWidth="2" strokeLinecap="round" opacity="0.55" />
          )}

          <g className="character-avatar-eyes">
            {expression === 'proud' || expression === 'happy' ? (
              <g fill="none" stroke="#1E293B" strokeWidth="2.4" strokeLinecap="round">
                <path d="M37 43 Q42 39 47 43" />
                <path d="M53 43 Q58 39 63 43" />
              </g>
            ) : expression === 'surprised' ? (
              <g>
                <ellipse cx="42" cy="42" rx="3.8" ry="4.5" fill="#1E293B" />
                <ellipse cx="58" cy="42" rx="3.8" ry="4.5" fill="#1E293B" />
                <circle cx="43.2" cy="40.6" r="1.25" fill="#FFFFFF" />
                <circle cx="59.2" cy="40.6" r="1.25" fill="#FFFFFF" />
              </g>
            ) : (
              <g>
                <ellipse cx="42" cy="42" rx={expression === 'stern' ? 3.2 : 2.9} ry={expression === 'stern' ? 2.1 : 3.1} fill="#1E293B" />
                <ellipse cx="58" cy="42" rx={expression === 'stern' ? 3.2 : 2.9} ry={expression === 'stern' ? 2.1 : 3.1} fill="#1E293B" />
                <circle cx="43" cy="41" r="0.9" fill="#FFFFFF" />
                <circle cx="59" cy="41" r="0.9" fill="#FFFFFF" />
              </g>
            )}
          </g>

          {expression === 'stern' ? (
            <g stroke="#334155" strokeWidth="2" fill="none" strokeLinecap="round">
              <line x1="37" y1="34" x2="47" y2="38" />
              <line x1="63" y1="34" x2="53" y2="38" />
            </g>
          ) : expression === 'confused' ? (
            <g stroke="#334155" strokeWidth="1.8" fill="none" strokeLinecap="round">
              <path d="M37 34 Q42 32 46 34" />
              <path d="M54 38 Q58 36 62 38" />
            </g>
          ) : expression === 'thinking' ? (
            <g stroke="#334155" strokeWidth="1.8" fill="none" strokeLinecap="round">
              <line x1="38" y1="34" x2="46" y2="32" />
              <line x1="54" y1="36" x2="62" y2="36" />
            </g>
          ) : (
            <g stroke="#334155" strokeWidth="1.5" fill="none" strokeLinecap="round">
              <path d="M38 35 Q42 33 46 35" />
              <path d="M54 35 Q58 33 62 35" />
            </g>
          )}

          {colors.glasses && (
            <g stroke="#334155" strokeWidth="1.4" fill="none">
              <rect x="35.5" y="37" width="13" height="9.5" rx="2.6" fill="#E2E8F0" fillOpacity="0.22" />
              <rect x="51.5" y="37" width="13" height="9.5" rx="2.6" fill="#E2E8F0" fillOpacity="0.22" />
              <path d="M48.5 41 H51.5" />
              <path d="M39 39.5 L43 39" stroke="#FFFFFF" strokeOpacity="0.75" />
              <path d="M55 39.5 L59 39" stroke="#FFFFFF" strokeOpacity="0.75" />
            </g>
          )}

          <path d="M49 45 Q48 48 50 48.5" fill="none" stroke="#92400E" strokeWidth="1.1" strokeLinecap="round" opacity="0.45" />
          <ellipse cx="35.5" cy="49" rx="3.4" ry="2" fill="#F43F5E" opacity="0.18" />
          <ellipse cx="64.5" cy="49" rx="3.4" ry="2" fill="#F43F5E" opacity="0.18" />

          {speaking ? (
            <g className="character-avatar-mouth">
              <path d="M43 51 Q50 48 57 51 Q56 59 50 59.5 Q44 59 43 51 Z" fill="#7F1D1D" />
              <path d="M45 57 Q50 54 55 57 Q50 60 45 57 Z" fill="#FB7185" />
              <path d="M45 51.5 Q50 49.5 55 51.5 L54 53 H46 Z" fill="#FFFFFF" />
            </g>
          ) : expression === 'happy' || expression === 'proud' ? (
            <path d="M43 51 Q50 58 57 51" stroke="#991B1B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          ) : expression === 'surprised' ? (
            <ellipse cx="50" cy="53" rx="3" ry="4" fill="#991B1B" />
          ) : expression === 'stern' ? (
            <line x1="44" y1="53" x2="56" y2="53" stroke="#991B1B" strokeWidth="2" strokeLinecap="round" />
          ) : expression === 'confused' ? (
            <path d="M44 53 Q47 51 50 54 Q53 57 56 53" stroke="#991B1B" strokeWidth="2" fill="none" strokeLinecap="round" />
          ) : expression === 'thinking' ? (
            <path d="M46 53 Q50 50 54 53" stroke="#991B1B" strokeWidth="2" fill="none" strokeLinecap="round" />
          ) : (
            <path d="M45 52 Q50 55 55 52" stroke="#991B1B" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          )}
        </g>

        {speaking && (
          <g className="character-avatar-sound" fill={colors.shirtDark}>
            <rect className="character-avatar-sound-bar" x="80" y="43" width="3" height="7" rx="1.5" />
            <rect className="character-avatar-sound-bar" x="85" y="39" width="3" height="13" rx="1.5" style={{ animationDelay: '-0.18s' }} />
            <rect className="character-avatar-sound-bar" x="90" y="45" width="3" height="6" rx="1.5" style={{ animationDelay: '-0.32s' }} />
          </g>
        )}
      </svg>
    </div>
  );
};
