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
  return <html lang="en"><body>{children}</body></html>;
}
