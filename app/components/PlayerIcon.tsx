// app/components/PlayerIcon.tsx
'use client';

import { useTheme } from '../../hooks/useTheme';
import { getPickerIcon, getPlayerIcon } from '../../lib/playerIcons';

type Props = {
  player: { id?: string; name?: string; emoji?: string };
};

/**
 * A player's icon for the active theme: wingding (Newsprint), initials (Clean)
 * or a themed emoji (Vaporwave / Comic). Sized by its parent's font size.
 */
export default function PlayerIcon({ player }: Props) {
  const { theme } = useTheme();
  const icon = getPlayerIcon(player, theme);

  if (theme === 'clean') {
    return (
      <span className="font-sans text-[0.62em] font-bold leading-none tracking-tight" aria-hidden="true">
        {icon}
      </span>
    );
  }

  return <span aria-hidden="true">{icon}</span>;
}

/** One choice in an icon picker: shows the stored wingding translated into the active theme. */
export function PickerIcon({ wingding }: { wingding: string }) {
  const { theme } = useTheme();
  return <>{getPickerIcon(wingding, theme)}</>;
}

/** Explains, in the Clean theme only, that the chosen icon shows in the other themes. */
export function PickerThemeNote() {
  const { theme } = useTheme();
  if (theme !== 'clean') return null;
  return (
    <p className="mb-3 text-xs font-bold text-black/55">
      The Clean theme shows initials. Your pick appears in the other themes.
    </p>
  );
}
