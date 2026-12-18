// Phone photos are made small before upload: longest side 1600px, JPEG.
// Redrawing on a canvas also drops the location and camera details stored inside the file.
export async function shrink(file, max = 1600) {
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), s = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * s); c.height = Math.round(b.height * s);
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close();
  return new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error('Could not read that photo')), 'image/jpeg', 0.8));
}
