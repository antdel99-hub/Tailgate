import 'leaflet/dist/leaflet.css';
import './globals.css';
import { Archivo } from 'next/font/google';

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo', display: 'swap' });

export const metadata = {
  title: 'Tailgate',
  description: 'Hunting, fishing and camping for your crew, on one map.',
  applicationName: 'Tailgate',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.png', apple: '/icon.png' },
  appleWebApp: { capable: true, title: 'Tailgate', statusBarStyle: 'black-translucent' },
  other: { 'apple-mobile-web-app-capable': 'yes' },
  formatDetection: { telephone: false },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#111111' }, { media: '(prefers-color-scheme: dark)', color: '#111111' }] };

export default function RootLayout({ children }) {
  // Sets the saved light or dark choice before the page paints, so it never flashes the other one. Settings in lib/tailgate.js changes it.
  return (
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.dataset.theme=JSON.parse(localStorage.getItem('tg.theme'))||'system'}catch{}" }} /></head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
