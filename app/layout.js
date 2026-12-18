import 'leaflet/dist/leaflet.css';
import './globals.css';

export const metadata = {
  title: 'Tailgate',
  description: 'Hunting, fishing, camping and work for your crew, on one map.',
  applicationName: 'Tailgate',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.png', apple: '/icon.png' },
  appleWebApp: { capable: true, title: 'Tailgate', statusBarStyle: 'black-translucent' },
  other: { 'apple-mobile-web-app-capable': 'yes' },
  formatDetection: { telephone: false },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#12332a' };

export default function RootLayout({ children }) {
  // Sets the saved light or dark choice before the page paints, so it never flashes the other one. Settings in lib/tailgate.js changes it.
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.dataset.theme=JSON.parse(localStorage.getItem('tg.theme'))||'system'}catch{}" }} /></head>
      <body>{children}</body>
    </html>
  );
}
