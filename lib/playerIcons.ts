// lib/playerIcons.ts
import type { ThemeId } from './themes';

/**
 * Player icons are stored as one of these wingding symbols (that's what every
 * picker saves, locally and in Firestore). Only the Newsprint theme shows them
 * as-is; other themes translate the stored symbol into their own icon:
 *   - Clean: the player's initials
 *   - Vaporwave / Comic: the emoji in the same slot of that theme's set
 * Keeping the slot means a player's choice maps to a consistent icon in every theme.
 */
export const WINGDING_ICONS = [
  // Game setup pickers (Custom, Yahtzee, Farkle)
  '☞', '✂', '☂', '☎', '✈', '✉', '✍', '✎', '☕', '⚓', '⚙', '⌚', '⌛', '⚖', '⚒', '⚗', '⚐', '⚑', '♟', '♜',
  // Player profile picker
  '✤', '✦', '✷', '✶', '✳', '✲', '✚', '✱', '✧', '✥', '❖', '✪', '✺', '✹', '✸', '⚘', '⚜', '☙', '☘',
];

const THEMED_ICONS: Record<'vaporwave' | 'comic', string[]> = {
  vaporwave: [
    '🌴', '🐬', '💾', '📼', '🌸', '🗿', '🪩', '🔮', '🍑', '🦩', '🌙', '💿', '🍹', '🎧', '🌊', '🛼', '📟', '🕶️', '🧃', '🌺',
    '🏝️', '🎞️', '🪐', '💎', '🦄', '🍒', '🌆', '🎹', '🛸', '🧊', '🍉', '📺', '🌈', '🐚', '💜', '🕹️', '🌅', '🍦', '🎐',
  ],
  comic: [
    '💥', '🦸', '🍕', '👾', '🦖', '🐙', '🚀', '🤡', '🍔', '🎈', '🦄', '🐸', '🌭', '🤖', '👻', '🧨', '🦕', '🥨', '🐔', '🎃',
    '🦆', '🍩', '🦀', '🐒', '🧀', '🌮', '🦑', '🐷', '🎺', '🥁', '🍿', '🐊', '🦜', '🧠', '🦷', '🐝', '🍌', '🧦', '🪀',
  ],
};

type IconPlayer = { id?: string; name?: string; emoji?: string };

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/** Which slot a player's stored icon occupies (falls back to a stable hash of their id/name). */
function iconSlot(player: IconPlayer): number {
  const index = player.emoji ? WINGDING_ICONS.indexOf(player.emoji) : -1;
  if (index >= 0) {
    return index;
  }
  return hashString(player.id || player.name || player.emoji || '');
}

/** "Ann Lee" -> "AL", "Ann" -> "A". */
export function getInitials(name: string | undefined): string {
  const words = (name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return '?';
  }
  const first = Array.from(words[0])[0] || '';
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] || '' : '';
  return (first + last).toUpperCase();
}

/** The icon for one player in the given theme. */
export function getPlayerIcon(player: IconPlayer, theme: ThemeId): string {
  if (theme === 'newsprint') {
    return player.emoji || '☞';
  }
  if (theme === 'clean') {
    return getInitials(player.name);
  }
  const set = THEMED_ICONS[theme];
  return set[iconSlot(player) % set.length];
}

/** Icon plus a trailing space for plain-text uses (share text, graph labels); empty in Clean, which shows names only. */
export function getPlayerIconPrefix(player: IconPlayer, theme: ThemeId): string {
  return theme === 'clean' ? '' : `${getPlayerIcon(player, theme)} `;
}

/** The icon a picker button shows for a stored wingding (Clean keeps the wingding, since its players show initials). */
export function getPickerIcon(wingding: string, theme: ThemeId): string {
  if (theme === 'newsprint' || theme === 'clean') {
    return wingding;
  }
  const set = THEMED_ICONS[theme];
  const index = WINGDING_ICONS.indexOf(wingding);
  return set[(index >= 0 ? index : hashString(wingding)) % set.length];
}
