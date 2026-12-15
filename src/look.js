// "Look" = semua pilihan pelanggan dalam satu objek.
// UI mengubah look -> main.js menerapkannya ke model 3D -> harga dihitung dari look.
import { SALON, COLORING_PRICE, OMBRE_PRICE } from './config.js';
import { STYLES, HAIR_COLORS, SKIN_TONES, FACE_PRESETS, CAPES, EYE_PRESETS, BROW_PRESETS, NOSE_PRESETS, MOUTH_PRESETS } from './catalog.js';

export function defaultLook() {
  return {
    style: 'botak',     // id gaya rambut
    hairColor: 0,       // indeks HAIR_COLORS
    ombre: -1,          // warna ujung gradasi (indeks HAIR_COLORS), -1 = tanpa gradasi
    skin: 11,           // indeks SKIN_TONES (Terang 5)
    face: 'oval',       // id FACE_PRESETS
    eye: 'natural',     // id EYE_PRESETS
    iris: 0,            // indeks IRIS_COLORS
    brow: 'natural',    // id BROW_PRESETS
    nose: 'natural',    // id NOSE_PRESETS
    mouth: 'natural',   // id MOUTH_PRESETS
    cape: 'hitam',      // id CAPES
    light: 'hangat',    // id LIGHT_PRESETS
  };
}

export const rupiah = v => 'Rp' + Math.round(v).toLocaleString('id-ID');

// Rincian biaya
export function priceLines(look) {
  const style = STYLES.find(s => s.id === look.style);
  const lines = [];
  if (look.style === 'botak') return lines;     // belum memilih gaya: tidak ada biaya
  lines.push({ label: `Potong & styling: ${style.name}`, price: style.price });
  if (look.hairColor !== 0) {
    lines.push({ label: `Pewarnaan: ${HAIR_COLORS[look.hairColor].name}`, price: COLORING_PRICE[look.style] });
  }
  if (look.ombre >= 0) {
    lines.push({ label: `Gradasi ke ${HAIR_COLORS[look.ombre].name}`, price: OMBRE_PRICE });
  }
  return lines;
}
export const totalPrice = look => priceLines(look).reduce((sum, l) => sum + l.price, 0);

// Tautan WhatsApp berisi ringkasan pilihan
export function whatsappLink(look, name = '', when = '') {
  const style = STYLES.find(s => s.id === look.style);
  const text = [
    `Halo ${SALON.name}, saya ingin booking dari Virtual Try-On Salon 3D:`,
    `• Gaya rambut: ${style.name}`,
    `• Warna rambut: ${HAIR_COLORS[look.hairColor].name}` + (look.ombre >= 0 ? `, gradasi ke ${HAIR_COLORS[look.ombre].name}` : ''),
    '',
    ...priceLines(look).map(l => `- ${l.label}: ${rupiah(l.price)}`),
    `Total estimasi: ${rupiah(totalPrice(look))}`,
    '',
    `Nama: ${name}`,
    `Jadwal yang diinginkan: ${when}`,
  ].join('\n');
  return `https://wa.me/${SALON.whatsapp}?text=${encodeURIComponent(text)}`;
}

// Nama-nama untuk teks info
export const describe = {
  style: look => STYLES.find(s => s.id === look.style),
  skin: look => SKIN_TONES[look.skin].name,
  face: look => FACE_PRESETS.find(f => f.id === look.face).name,
  eye: look => EYE_PRESETS.find(f => f.id === look.eye).name,
  brow: look => BROW_PRESETS.find(f => f.id === look.brow).name,
  nose: look => NOSE_PRESETS.find(f => f.id === look.nose).name,
  mouth: look => MOUTH_PRESETS.find(f => f.id === look.mouth).name,
  cape: look => CAPES.find(c => c.id === look.cape),
};
