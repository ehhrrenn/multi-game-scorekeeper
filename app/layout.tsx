// app/layout.tsx
import type { Metadata, Viewport } from 'next';
import { Comic_Neue } from 'next/font/google';
import './globals.css';
import BottomNav from './components/BottomNav';
import ServiceWorkerRegister from './components/ServiceWorkerRegister';
import { themeBootScript } from '../lib/themes';

// Bundled so the Comic Sans theme looks the same on phones that don't ship Comic Sans.
// preload: false — only the comic theme uses it, so other themes don't download it.
const comicNeue = Comic_Neue({ weight: ['400', '700'], subsets: ['latin'], display: 'swap', variable: '--font-comic-neue', preload: false });

export const metadata: Metadata = {
  title: 'Scorekeeper Pro',
  description: 'Scores Kept. Scores Settled.',
  appleWebApp: {
    title: 'Scorekeeper',
    statusBarStyle: 'black-translucent',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#111111',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={comicNeue.variable} suppressHydrationWarning>
      <head>
        {/* Applies the saved theme before first paint (no flash of the default theme). */}
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="bg-canvas text-black antialiased">
        {children}
        <BottomNav />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}