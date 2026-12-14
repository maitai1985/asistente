import React, { useState } from 'react';
import { AvatarStyle } from '../types/chat';

interface AssistantAvatarProps {
  style: AvatarStyle;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SCULPTURE_IMG = '/src/assets/images/modern_prism_emblem_1796834204563.jpg';

export const AssistantAvatar: React.FC<AssistantAvatarProps> = ({
  style,
  name,
  size = 'md',
}) => {
  const [imgError, setImgError] = useState(false);

  const dim =
    size === 'sm'
      ? 'w-7 h-7 rounded-lg'
      : size === 'lg'
      ? 'w-12 h-12 rounded-xl'
      : size === 'xl'
      ? 'w-20 h-20 rounded-2xl shadow-lg shadow-blue-500/10'
      : 'w-8 h-8 rounded-xl';

  const iconSize =
    size === 'sm' ? 15 : size === 'lg' ? 24 : size === 'xl' ? 36 : 18;
  const initial = (name.trim()[0] || 'N').toUpperCase();

  if (style === 'sculpture' && !imgError) {
    return (
      <div
        className={`${dim} overflow-hidden shrink-0 border border-slate-200/90 dark:border-white/15 bg-slate-900`}
      >
        <img
          src={SCULPTURE_IMG}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dim} flex items-center justify-center shrink-0 border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#171923] shadow-2xs`}
      style={{ color: 'var(--accent)' }}
      aria-hidden="true"
    >
      {style === 'monogram' ? (
        <span className="font-editorial font-semibold text-sm">{initial}</span>
      ) : style === 'prism' ? (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polygon points="12 2 21 19 3 19 12 2" />
          <line x1="12" y1="2" x2="12" y2="19" />
        </svg>
      ) : style === 'wave' ? (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 12h2l2.5-6 4 12 3.5-9 2 3H21" />
        </svg>
      ) : (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="3" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(35 12 12)" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-35 12 12)" />
        </svg>
      )}
    </div>
  );
};
