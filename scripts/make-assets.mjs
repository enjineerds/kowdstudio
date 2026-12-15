// Builds the cobalt/yellow duotone versions of the hero photo.
// Source photo: hand.jpg, supplied by the site owner (black and white, wooden mannequin hand with strings).
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, 'hand-original.jpg');
const out = path.join(here, '..', 'public', 'img');

// Seven-stop gradient map, navy -> cobalt -> yellow -> cream
const R = [0.03, 0.06, 0.1, 0.1, 0.55, 0.98, 1];
const G = [0.06, 0.14, 0.21, 0.21, 0.5, 0.83, 0.97];
const B = [0.25, 0.6, 0.85, 0.85, 0.6, 0.25, 0.8];
const lut = (t, ch) => {
  const x = Math.min(0.999999, Math.max(0, t)) * (ch.length - 1);
  const i = Math.floor(x);
  return ch[i] + (ch[i + 1] - ch[i]) * (x - i);
};

async function duotone(width, name, quality) {
  const { data, info } = await sharp(src)
    .resize({ width })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const px = Buffer.alloc(info.width * info.height * 3);
  for (let i = 0; i < data.length; i++) {
    const t = Math.min(1, Math.max(0, (data[i] / 255) * 2.6 - 1.05));
    px[i * 3] = Math.round(lut(t, R) * 255);
    px[i * 3 + 1] = Math.round(lut(t, G) * 255);
    px[i * 3 + 2] = Math.round(lut(t, B) * 255);
  }
  await sharp(px, { raw: { width: info.width, height: info.height, channels: 3 } })
    .webp({ quality })
    .toFile(path.join(out, name));
  console.log(name, info.width, 'x', info.height);
}

await duotone(1400, 'hand-duo-1400.webp', 78);
await duotone(760, 'hand-duo-760.webp', 76);

// ---------------------------------------------------------------
// Puppet cutout. The wooden figure is much darker than the sky, so an alpha
// matte is derived from the photo's own luminance, closed over the white
// strings that cross the body, then colored with the same navy -> yellow ramp.
// ---------------------------------------------------------------
async function puppet() {
  const left = 768, top = 1911, width = 1024, height = 1820;
  const { data: lum } = await sharp(src).extract({ left, top, width, height }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const n = width * height;
  let a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = Math.min(1, Math.max(0, (140 - lum[i]) / 45));

  // separable max (dilate) and min (erode) with radius r, applied as a closing
  const filt = (src, r, pick) => {
    const tmp = new Float32Array(n), out = new Float32Array(n);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let v = src[y * width + x];
      for (let k = Math.max(0, x - r); k <= Math.min(width - 1, x + r); k++) v = pick(v, src[y * width + k]);
      tmp[y * width + x] = v;
    }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let v = tmp[y * width + x];
      for (let k = Math.max(0, y - r); k <= Math.min(height - 1, y + r); k++) v = pick(v, tmp[k * width + x]);
      out[y * width + x] = v;
    }
    return out;
  };
  const R = 11;
  const closed = filt(filt(a, R, Math.max), R, Math.min);

  // bounding box of the matte
  let x0 = width, y0 = height, x1 = 0, y1 = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (closed[y * width + x] > 0.5) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const rgba = Buffer.alloc(bw * bh * 4);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = (y + y0) * width + (x + x0), o = (y * bw + x) * 4;
    // pixels hidden under a string get the local dark body tone instead of white
    const l = a[i] > 0.5 ? Math.min(lum[i], 78) : 38;
    const t = Math.min(1, Math.max(0, (l - 18) / 87)) * 0.9;
    rgba[o] = Math.round(lut(t, R_) * 255);
    rgba[o + 1] = Math.round(lut(t, G_) * 255);
    rgba[o + 2] = Math.round(lut(t, B_) * 255);
    rgba[o + 3] = Math.round(Math.min(1, Math.max(0, (closed[i] - 0.2) / 0.6)) * 255);
  }
  const PAD = 14;
  const fig = await sharp(rgba, { raw: { width: bw, height: bh, channels: 4 } })
    .resize({ height: 640 })
    .blur(0.6)
    .extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const { width: fw, height: fh } = await sharp(fig).metadata();
  // yellow sticker outline: the figure's own silhouette, grown by a few pixels
  const fa = await sharp(fig).extractChannel(3).raw().toBuffer();
  const GROW = 8;
  const gr = Buffer.alloc(fw * fh);
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    let m = 0;
    for (let dy = -GROW; dy <= GROW && m < 255; dy++) {
      const yy = y + dy; if (yy < 0 || yy >= fh) continue;
      for (let dx = -GROW; dx <= GROW; dx++) {
        const xx = x + dx; if (xx < 0 || xx >= fw || dx * dx + dy * dy > GROW * GROW) continue;
        const v = fa[yy * fw + xx]; if (v > m) m = v;
      }
    }
    gr[y * fw + x] = m;
  }
  const soft = await sharp(gr, { raw: { width: fw, height: fh, channels: 1 } }).blur(0.9).extractChannel(0).raw().toBuffer();
  if (soft.length !== fw * fh) throw new Error('unexpected mask size ' + soft.length);
  const stk = Buffer.alloc(fw * fh * 4);
  for (let i = 0; i < fw * fh; i++) { stk[i * 4] = 255; stk[i * 4 + 1] = 210; stk[i * 4 + 2] = 63; stk[i * 4 + 3] = soft[i]; }
  const sticker = await sharp(stk, { raw: { width: fw, height: fh, channels: 4 } }).png().toBuffer();
  await sharp(sticker)
    .composite([{ input: fig }])
    .webp({ quality: 88, alphaQuality: 95 })
    .toFile(path.join(out, 'puppet.webp'));
  console.log('puppet.webp', bw, 'x', bh);
}
const R_ = R, G_ = G, B_ = B;
await puppet();
