export default function manifest() {
  return {
    name: 'Tailgate', short_name: 'Tailgate', id: '/', start_url: '/', scope: '/', display: 'standalone',
    background_color: '#12332a', theme_color: '#12332a',
    icons: [{ src: '/icon.png', sizes: '512x512', type: 'image/png' }],
  };
}
