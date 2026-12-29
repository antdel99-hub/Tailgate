// Phone photos are made small before upload: longest side 1600px, JPEG.
// Redrawing on a canvas also drops the location and camera details stored inside the file.
export async function shrink(file, max = 1600) {
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), s = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * s); c.height = Math.round(b.height * s);
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close();
  return new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error('Could not read that photo')), 'image/jpeg', 0.8));
}

// A picture in two sizes from one read: full for looking closely, small for lists.
export async function twoSizes(file) {
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const at = (max, q) => { const s = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.width * s)); c.height = Math.max(1, Math.round(b.height * s)); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    return new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error('Could not read that photo')), 'image/jpeg', q)); };
  try { return [await at(1600, 0.8), await at(360, 0.7)]; } finally { b.close(); }
}

// When a photo was taken, from the details a camera stores inside a JPEG: "2026:11:14 06:42:10", or null.
// It's the time on the camera's own clock. Must be read from the original file, since shrinking drops it.
export async function takenAt(file) {
  let v; try { v = new DataView(await file.slice(0, 262144).arrayBuffer()); } catch { return null; }
  try {
    if (v.getUint16(0) !== 0xFFD8) return null;
    for (let i = 2; i + 4 < v.byteLength;) {
      const m = v.getUint16(i), n = v.getUint16(i + 2);
      if (m === 0xFFDA || m >> 8 !== 0xFF) return null;
      if (m === 0xFFE1 && v.getUint32(i + 4) === 0x45786966) {   // "Exif"
        const t = i + 10, le = v.getUint16(t) === 0x4949, u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le);
        const find = (dir, tag) => { for (let k = 0, c = u16(dir); k < c; k++) { const e = dir + 2 + k * 12; if (u16(e) === tag) return e; } return 0; };
        const text = e => { if (!e) return null; let s = ''; for (let k = 0, o = u32(e + 8); k < 19; k++) s += String.fromCharCode(v.getUint8(t + o + k)); return /^(19|20)\d\d:[01]\d:[0-3]\d [0-2]\d:[0-5]\d:[0-5]\d$/.test(s) ? s : null; };
        const ifd = u32(4), sub = find(ifd, 0x8769);
        return (sub && (text(find(u32(sub + 8), 0x9003)) || text(find(u32(sub + 8), 0x9004)))) || text(find(ifd, 0x0132));
      }
      i += 2 + n;
    }
  } catch { /* cut short or damaged: no date */ }
  return null;
}
