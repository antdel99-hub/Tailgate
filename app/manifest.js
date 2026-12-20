export default function manifest() {
  return {
    name: 'Tailgate', short_name: 'Tailgate', id: '/', start_url: '/', scope: '/', display: 'standalone',
    background_color: '#0a0a0a', theme_color: '#111111',
    icons: [{ src: '/icon.png', sizes: '512x512', type: 'image/png' }],
  };
}
