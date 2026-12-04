// app/components/ThemeIcon.tsx
'use client';

import type { ReactNode } from 'react';
import { useTheme } from '../../hooks/useTheme';
import type { ThemeId } from '../../lib/themes';

/**
 * Every interface icon in the app, by meaning. Newsprint keeps the original
 * wingdings, Clean draws thin SVG line icons, and Vaporwave / Comic swap in
 * their own emoji. Icons size themselves to the surrounding font size (1em).
 */
export type IconName =
  | 'brand' | 'home' | 'players' | 'history' | 'notes' | 'theme'
  | 'choosy' | 'custom' | 'savedGame' | 'yahtzee' | 'farkle'
  | 'go' | 'start' | 'close' | 'edit' | 'check' | 'share' | 'restart' | 'backspace'
  | 'up' | 'down' | 'cloud' | 'dice' | 'hotDice' | 'bust' | 'warning' | 'trash' | 'photo'
  | 'wins' | 'winRate' | 'played' | 'losses' | 'standings' | 'grid' | 'graph'
  | 'die1' | 'die2' | 'die3' | 'die4' | 'die5' | 'die6';

type GlyphTheme = Exclude<ThemeId, 'clean'>;

const GLYPHS: Record<GlyphTheme, Record<IconName, string>> = {
  newsprint: {
    brand: '❖', home: '⌂', players: '❖', history: '✧', notes: '✎', theme: '◐',
    choosy: '☞', custom: '✷', savedGame: '✤', yahtzee: '⚄', farkle: '⚅',
    go: '▸', start: '✦', close: '✕', edit: '✎', check: '✓', share: '↗', restart: '↻', backspace: '⌫',
    up: '↑', down: '↓', cloud: '◈', dice: '⚂', hotDice: '⚅', bust: '💥', warning: '❗', trash: '✕', photo: '▣',
    wins: '✶', winRate: '✪', played: '✷', losses: '✕', standings: '✪', grid: '✚', graph: '✧',
    die1: '⚀', die2: '⚁', die3: '⚂', die4: '⚃', die5: '⚄', die6: '⚅',
  },
  vaporwave: {
    brand: '💠', home: '🏝️', players: '👯', history: '📼', notes: '💌', theme: '🌗',
    choosy: '🔮', custom: '💾', savedGame: '💿', yahtzee: '🎲', farkle: '🎰',
    go: '⏩', start: '🌅', close: '✖️', edit: '🖊️', check: '💜', share: '📡', restart: '🔁', backspace: '⏪',
    up: '🔼', down: '🔽', cloud: '☁️', dice: '🎲', hotDice: '🔥', bust: '💔', warning: '⚠️', trash: '🗑️', photo: '📸',
    wins: '🌟', winRate: '💯', played: '🕹️', losses: '🥀', standings: '🏆', grid: '🪟', graph: '📈',
    die1: '１', die2: '２', die3: '３', die4: '４', die5: '５', die6: '６',
  },
  comic: {
    brand: '💥', home: '🏠', players: '🦸', history: '📜', notes: '🗒️', theme: '🎨',
    choosy: '👆', custom: '📝', savedGame: '🗂️', yahtzee: '🎲', farkle: '🧨',
    go: '👉', start: '🚀', close: '❌', edit: '✏️', check: '👍', share: '📣', restart: '🔄', backspace: '🔙',
    up: '⬆️', down: '⬇️', cloud: '💭', dice: '🎲', hotDice: '🔥', bust: '💥', warning: '🚨', trash: '🗑️', photo: '📸',
    wins: '⭐', winRate: '💯', played: '🎮', losses: '💀', standings: '🥇', grid: '🔢', graph: '📈',
    die1: '1️⃣', die2: '2️⃣', die3: '3️⃣', die4: '4️⃣', die5: '5️⃣', die6: '6️⃣',
  },
};

const PIP = {
  tl: [8.5, 8.5], tr: [15.5, 8.5], ml: [8.5, 12], mr: [15.5, 12], bl: [8.5, 15.5], br: [15.5, 15.5], c: [12, 12],
} as const;
const DIE_PIPS: Record<number, (keyof typeof PIP)[]> = {
  1: ['c'], 2: ['tl', 'br'], 3: ['tl', 'c', 'br'], 4: ['tl', 'tr', 'bl', 'br'],
  5: ['tl', 'tr', 'c', 'bl', 'br'], 6: ['tl', 'tr', 'ml', 'mr', 'bl', 'br'],
};

function die(n: number): ReactNode {
  return (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.5" />
      {DIE_PIPS[n].map((key) => (
        <circle key={key} cx={PIP[key][0]} cy={PIP[key][1]} r="1.25" fill="currentColor" stroke="none" />
      ))}
    </>
  );
}

const close = <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />;
const players = (
  <>
    <circle cx="9" cy="8.5" r="3.25" />
    <path d="M3 19.5c.7-3.3 3.1-5 6-5s5.3 1.7 6 5" />
    <path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.7c1.8.6 3 2.2 3.5 4.8" />
  </>
);
const trophy = (
  <>
    <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
    <path d="M8 6H5.5v1A3 3 0 0 0 8.4 10M16 6h2.5v1a3 3 0 0 1-2.9 3M12 13v3.5M8.5 20h7M9.5 16.5h5" />
  </>
);
const graph = <path d="M4 4v16h16M7.5 15l3.5-4.5 3 2.5 5-6.5" />;

const LINE_ICONS: Record<IconName, ReactNode> = {
  brand: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 9h8M8 12h8M8 15h5" />
    </>
  ),
  home: <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />,
  players,
  history: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  notes: (
    <>
      <path d="M6 3.5h9l3.5 3.5v13.5H6z" />
      <path d="M14.5 3.5V7.5h4M9 11.5h6.5M9 15h6.5" />
    </>
  ),
  theme: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none" />
    </>
  ),
  choosy: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  custom: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="2" />
      <path d="M8.5 8h7M8.5 12h7M8.5 16h4" />
    </>
  ),
  savedGame: (
    <>
      <path d="M6.5 4h11a1 1 0 0 1 1 1v15.5L12 16.5l-6.5 4V5a1 1 0 0 1 1-1z" />
    </>
  ),
  yahtzee: die(5),
  farkle: die(6),
  go: <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  start: <path d="M8 5.5v13l10.5-6.5z" />,
  close,
  edit: (
    <>
      <path d="M4.5 19.5h3.8L18.6 9.2l-3.8-3.8L4.5 15.7z" />
      <path d="M13.2 7l3.8 3.8" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  share: <path d="M12 3.5V15M7.5 8 12 3.5 16.5 8M5.5 12.5V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-6.5" />,
  restart: <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v4h4" />,
  backspace: (
    <>
      <path d="M8.5 5.5H19a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8.5L3 12z" />
      <path d="M11 9.5l5 5M16 9.5l-5 5" />
    </>
  ),
  up: <path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" />,
  down: <path d="M12 5v14M6.5 13.5 12 19l5.5-5.5" />,
  cloud: <path d="M7.5 18.5h9.5a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.2 3.4 3.4 0 0 0 .7 6.8z" />,
  dice: die(3),
  hotDice: die(6),
  bust: <path d="M13 3 5 13.5h6L10 21l8-10.5h-6z" />,
  warning: (
    <>
      <path d="M12 4 3 19.5h18z" />
      <path d="M12 10v4" />
      <circle cx="12" cy="16.8" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.5 11v5.5M13.5 11v5.5" />,
  photo: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M4 17.5l4.5-4.5 3.5 3.5 2.5-2.5 5 5" />
    </>
  ),
  wins: trophy,
  winRate: (
    <>
      <path d="M18.5 5.5l-13 13" />
      <circle cx="7.5" cy="7.5" r="2.5" />
      <circle cx="16.5" cy="16.5" r="2.5" />
    </>
  ),
  played: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M4 10h16M10 10v10" />
    </>
  ),
  losses: close,
  standings: <path d="M4 20h16M5.5 20v-6h4v6M9.5 20V9h5v11M14.5 20v-8h4v8" />,
  grid: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 9.5h16M4 14.5h16M10 4v16" />
    </>
  ),
  graph,
  die1: die(1), die2: die(2), die3: die(3), die4: die(4), die5: die(5), die6: die(6),
};

/** The glyph for an icon in a text-only context (Clean has no glyphs, so it borrows Newsprint's). */
export function iconGlyph(name: IconName, theme: ThemeId): string {
  return GLYPHS[theme === 'clean' ? 'newsprint' : theme][name];
}

type Props = {
  name: IconName;
  className?: string;
};

export default function ThemeIcon({ name, className = '' }: Props) {
  const { theme } = useTheme();

  if (theme === 'clean') {
    return (
      <svg
        viewBox="0 0 24 24"
        width="1em"
        height="1em"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={`inline-block shrink-0 align-[-0.125em] ${className}`}
      >
        {LINE_ICONS[name]}
      </svg>
    );
  }

  return (
    <span aria-hidden="true" className={`ui-icon ${className}`}>
      {GLYPHS[theme][name]}
    </span>
  );
}
