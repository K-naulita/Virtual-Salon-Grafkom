// Tekstur prosedural (dibuat dengan Canvas 2D, tanpa file gambar dari luar).
// Setiap fungsi mengembalikan THREE.CanvasTexture; beberapa juga membuat normal map
// dari peta ketinggian (height map -> normal map dengan operator Sobel).
import * as THREE from 'three';

export function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function toTexture(canvas, { srgb = true, repeat = [1, 1], aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  return t;
}

// Height (grayscale canvas) -> normal map canvas (Sobel)
export function heightToNormal(hc, strength = 2) {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h), octx = out.getContext('2d');
  const img = octx.createImageData(w, h), d = img.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return out;
}

// Kain jubah: warna dasar + motif batik kawung (opsional) + pola anyaman kain
export function capeTextures(hex, motif) {
  const N = 1024, c = makeCanvas(N), ctx = c.getContext('2d');
  const col = new THREE.Color(hex);
  const lum = col.r * 0.3 + col.g * 0.59 + col.b * 0.11;
  ctx.fillStyle = hex; ctx.fillRect(0, 0, N, N);
  const inkLight = lum < 0.35;
  const ink = inkLight ? 'rgba(235,215,170,0.55)' : 'rgba(40,25,20,0.45)';
  const ink2 = inkLight ? 'rgba(235,215,170,0.25)' : 'rgba(40,25,20,0.2)';
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 4;
  if (motif === 'kawung') {
    const s = 128;
    for (let y = 0; y <= N; y += s) for (let x = 0; x <= N; x += s) {
      for (let k = 0; k < 4; k++) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(k * Math.PI / 2 + Math.PI / 4);
        ctx.beginPath(); ctx.ellipse(0, -s * 0.3, s * 0.15, s * 0.28, 0, 0, Math.PI * 2);
        ctx.fillStyle = ink2; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, -s * 0.3, s * 0.05, s * 0.11, 0, 0, Math.PI * 2); ctx.fillStyle = ink; ctx.fill();
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
    }
  }
  // anyaman kain
  const img = ctx.getImageData(0, 0, N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const w = ((x >> 1) + (y >> 1)) & 1 ? 0.97 : 1.03;
    const i = (y * N + x) * 4; d[i] *= w; d[i + 1] *= w; d[i + 2] *= w;
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, { repeat: [3, 2] });
}

let _weaveNormal = null;
export function weaveNormal() {
  if (_weaveNormal) return _weaveNormal;
  const N = 128, hc = makeCanvas(N), ctx = hc.getContext('2d');
  const img = ctx.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x % 8) / 8, v = (y % 8) / 8;
    const warp = ((Math.floor(x / 8) + Math.floor(y / 8)) & 1);
    const h = warp ? Math.sin(u * Math.PI) : Math.sin(v * Math.PI);
    const i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = h * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  _weaveNormal = toTexture(heightToNormal(hc, 1.2), { srgb: false, repeat: [110, 60] });
  return _weaveNormal;
}

// Tekstur helai rambut: R = variasi helai, G = shift map (untuk highlight Kajiya-Kay)
export function strandTexture() {
  const W = 256, H = 256, c = makeCanvas(W, H), ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H), d = img.data, r = rng(5);
  const cols = new Float32Array(W).map(() => r());
  const cols2 = new Float32Array(W).map(() => r());
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const along = 0.85 + 0.15 * Math.sin(y * 0.15 + cols[x] * 20);
    d[i] = Math.min(255, (0.55 + cols[x] * 0.45) * along * 255);
    d[i + 1] = (cols2[x] * 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(y * 0.05 + cols2[x] * 9))) * 255;
    d[i + 2] = 128; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = toTexture(c, { srgb: false });
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// Normal map pori kulit (halus)
export function skinPoreNormal() {
  const N = 256, hc = makeCanvas(N), ctx = hc.getContext('2d'), r = rng(21);
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, N, N);
  for (let k = 0; k < 1800; k++) {
    const x = r() * N, y = r() * N;
    ctx.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.25})`;
    ctx.beginPath(); ctx.arc(x, y, 0.6 + r() * 1.1, 0, 7); ctx.fill();
  }
  ctx.filter = 'blur(0.6px)'; ctx.drawImage(hc, 0, 0); ctx.filter = 'none';
  return toTexture(heightToNormal(hc, 1.5), { srgb: false, repeat: [7, 7] });
}
