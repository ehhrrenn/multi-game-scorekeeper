// app/components/ThemePicker.tsx
'use client';

import { useState } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { THEMES } from '../../lib/themes';
import ThemeIcon from './ThemeIcon';

/** Round header button that opens a bottom sheet for choosing this device's theme. */
export default function ThemePicker() {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-10 h-10 rounded-full bg-panel border border-black/20 text-black hover:border-black flex items-center justify-center text-lg active:scale-95 transition-colors"
        aria-label="Choose theme"
        title="Theme"
      >
        <ThemeIcon name="theme" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-[90] bg-black/45" onClick={() => setOpen(false)} />
          <div
            role="dialog"
            aria-label="Choose a theme"
            className="fixed bottom-0 left-0 right-0 z-[100] mx-auto max-w-screen-md border-x border-t border-black/30 bg-canvas p-4 pb-28 text-black shadow-[0_-10px_30px_rgba(0,0,0,0.22)] animate-in slide-in-from-bottom-full"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-2xl font-black font-display">Theme</h2>
              <button
                onClick={() => setOpen(false)}
                className="h-9 px-3 border border-black/20 bg-white text-sm font-bold active:scale-95 transition"
              >
                Done
              </button>
            </div>
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.14em] text-black/55">Saved on this device</p>

            <div className="grid gap-2">
              {THEMES.map((option) => {
                const selected = option.id === theme;
                const [bg, surface, ink, accent] = option.swatch;
                return (
                  <button
                    key={option.id}
                    onClick={() => setTheme(option.id)}
                    aria-pressed={selected}
                    className={`flex w-full items-center gap-3 border p-3 text-left transition ${selected ? 'border-black bg-white ring-2 ring-black ring-inset' : 'border-black/20 bg-panel active:bg-black/5'}`}
                  >
                    {/* Fixed colours on purpose: each swatch previews its own theme. */}
                    <span
                      aria-hidden="true"
                      className="relative h-12 w-12 shrink-0 overflow-hidden border"
                      style={{ background: bg, borderColor: ink }}
                    >
                      <span className="absolute left-1.5 top-1.5 h-4 w-7" style={{ background: surface, border: `1px solid ${ink}` }} />
                      <span className="absolute bottom-1.5 left-1.5 h-2 w-6" style={{ background: ink }} />
                      <span className="absolute bottom-1.5 right-1.5 h-3 w-3 rounded-full" style={{ background: accent }} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-black">{option.name}</span>
                      <span className="block text-xs font-bold text-black/55">{option.description}</span>
                    </span>
                    <span className={`text-lg font-black ${selected ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true"><ThemeIcon name="check" /></span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </>
  );
}
