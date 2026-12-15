// =============================================================
//  KONFIGURASI SALON MITRA (UMKM)
//  Pemilik salon cukup mengubah file ini: nama, nomor WhatsApp,
//  dan harga. Tidak perlu menyentuh kode lain.
//  Harga di bawah mengikuti contoh daftar harga salon UMKM; ganti dengan harga mitra.
// =============================================================

export const SALON = {
  name: 'Salon Ayu',
  city: 'Surabaya',
  whatsapp: '6281234567890 ',   
};

// Harga potong + styling untuk tiap gaya rambut (potong, cuci, blow/styling).
// Mengacu daftar harga salon UMKM: Potong Rp15.000, Potong Cuci Blow Rp20.000.
export const STYLE_PRICES = {
  botak: 0,
  curly: 45000,       // potong rapikan + cuci + blow + catok/curling ikal
  bob: 30000,         // potong bob + cuci blow
  layer: 35000,       // layer sebahu + poni, butuh lebih banyak waktu
  straight: 25000,    // potong rapikan rambut panjang + cuci blow
  ponytail: 20000,    // cuci + blow + diikat
};

// Biaya pewarnaan (bila warna yang dipilih bukan "Hitam Natural"), menurut panjang rambut:
// Pendek Rp100.000, Medium Rp120.000, Panjang Rp200.000
export const COLORING_PRICE = {
  curly: 200000,
  bob: 100000,
  layer: 120000,
  straight: 200000,
  ponytail: 200000,
};

// Biaya tambahan gradasi warna (ombre)
export const OMBRE_PRICE = 200000;
