// Antarmuka: 3 tab (Rambut, Wajah, Suasana), popup info saat objek 3D diklik,
// nota estimasi biaya yang "tercetak", dan booking lewat WhatsApp.
import { SALON } from './config.js';
import { STYLES, HAIR_COLORS, SKIN_TONES, FACE_PRESETS, CAPES, LIGHT_PRESETS, CAMERA_PRESETS, EYE_PRESETS, IRIS_COLORS, BROW_PRESETS, NOSE_PRESETS, MOUTH_PRESETS } from './catalog.js';
import { rupiah, priceLines, totalPrice, whatsappLink, describe, defaultLook } from './look.js';

const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = matchMedia('(hover: hover)').matches;

// ---------- potongan markup kecil ----------
const strips = (list, cls = '') => `<div class="strips ${cls}">` + list.map((c, i) =>
  `<button class="strip" data-i="${i}" style="--c:${c.hex}" title="${c.name}" aria-label="${c.name}" aria-pressed="false"><span></span></button>`).join('') + '</div>';
const dots = list => list.map((c, i) =>
  `<button class="dot" data-i="${i}" style="--c:${c.hex}" title="${c.name}" aria-label="${c.name}" aria-pressed="false"><span></span></button>`).join('');
const chips = list => list.map(x => `<button class="chip" data-id="${x.id}" aria-pressed="false">${x.name}</button>`).join('');
// pilihan fitur wajah: kartu dengan ilustrasi (render close-up avatar), sama seperti gaya rambut
const feats = (prop, list) => `<div class="styles feat" id="${prop}Chips">` + list.map(x => `
  <button class="style" data-id="${x.id}" aria-pressed="false">
    <span class="ph"><img src="assets/thumbs/face/${prop}-${x.id}.webp" alt="" width="320" height="320" loading="lazy"></span>
    <span class="st-n">${x.name}</span>
  </button>`).join('') + '</div>';
// warna kulit: 5 kelompok, tiap kelompok satu baris 7 bulatan besar
const skinGroups = () => [...new Set(SKIN_TONES.map(t => t.group))].map(g => {
  const idx = SKIN_TONES.map((t, i) => i).filter(i => SKIN_TONES[i].group === g);
  return `<p class="sub">${g}</p><div class="dots big">` + idx.map(i =>
    `<button class="dot" data-i="${i}" style="--c:${SKIN_TONES[i].hex}" title="${SKIN_TONES[i].name}" aria-label="${SKIN_TONES[i].name}" aria-pressed="false"><span></span></button>`).join('') + '</div>';
}).join('');
const diceIcon = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r=".8"/><circle cx="15" cy="15" r=".8"/><circle cx="15" cy="9" r=".8"/><circle cx="9" cy="15" r=".8"/></svg>';
const chev = '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>';

// keterangan tambahan untuk pilihan suasana
const LIGHT_INFO = { hangat: ['#ffb56e', 'Lampu kuning, kulit tampak hangat.'], studio: ['#f1f4ff', 'Putih terang, warna rambut tampak apa adanya.'] };
const CAPE_INFO = { hitam: 'Kain polos anti air.', batik: 'Motif kawung dari Jawa.' };

// kelompok fitur wajah di tab Wajah (satu accordion per kelompok)
const FACE_GROUPS = [
  { prop: 'face', cat: 'wajah', title: 'Bentuk wajah', list: FACE_PRESETS, note: 'Mengubah rahang, dagu, pipi, dan panjang wajah.' },
  { prop: 'eye', cat: 'mata', title: 'Mata', list: EYE_PRESETS },
  { prop: 'brow', cat: 'mata', title: 'Alis', list: BROW_PRESETS },
  { prop: 'nose', cat: 'wajah', title: 'Hidung', list: NOSE_PRESETS },
  { prop: 'mouth', cat: 'wajah', title: 'Mulut', list: MOUTH_PRESETS },
];

export function initUI(app) {
  $('#salonName').textContent = SALON.name;
  $('#salonCity').textContent = SALON.city;
  $('#slipSalon').textContent = SALON.name;
  $('#slipDate').textContent = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  document.title = SALON.name + ' | Virtual Try-On 3D';

  // ---------- isi tab ----------
  $('#tab-hair').innerHTML = `
    <div class="row-h"><h4>Gaya</h4><button class="btn soft dice" id="shuffleHair">${diceIcon}Acak gaya</button></div>
    <div class="styles">${STYLES.map(s => `
      <button class="style" data-id="${s.id}" aria-pressed="false">
        <span class="ph"><img src="assets/thumbs/${s.id}.webp" alt="" width="320" height="320" loading="lazy"></span>
        <span class="st-n">${s.name}</span><span class="st-p">${rupiah(s.price)}</span>
      </button>`).join('')}</div>
    <p class="hint" id="styleDesc"></p>
    <h4>Warna <span class="cur" id="hairName"></span></h4>
    ${strips(HAIR_COLORS).replace('class="strips', 'id="hairSw" class="strips')}
    <h4>Ujung rambut</h4>
    <div class="fade">
      <div class="tress" id="tress" aria-hidden="true"></div>
      <div>
        <div class="chips"><button class="chip" id="noOmbre" aria-pressed="false">Tanpa gradasi</button></div>
        ${strips(HAIR_COLORS, 'small').replace('class="strips', 'id="ombreSw" class="strips')}
      </div>
    </div>
    <p class="hint">Pilih warna ujung. Warna berubah pelan dari tengah rambut ke ujung.</p>`;

  $('#tab-face').innerHTML = `
    <section class="camcard" data-cat="kamera" data-state="off">
      <h4>Coba di wajahmu</h4>
      <p>Nyalakan kamera, rambut pilihanmu langsung menempel di kepalamu dan ikut gerak kepala. Video hanya diproses di perangkat ini.</p>
      <button class="btn dark" id="camBtn" aria-pressed="false">Nyalakan kamera</button>
      <div class="st"><i></i><span id="camStatus">Status: mati</span></div>
    </section>
    <div data-cat="kulit"><h4>Pilihanmu <span class="cur" id="skinName"></span></h4><div id="skinSw">${skinGroups()}</div></div>
    <div class="row-h" data-cat="wajah"><h4>Bentuk dan fitur</h4><button class="btn soft dice" id="randFace">${diceIcon}Acak wajah</button></div>
    ${FACE_GROUPS.map((g, i) => `
      <details class="acc" open data-cat="${g.cat}">
        <summary>${g.title}<span class="cur" data-cur="${g.prop}"></span>${chev}</summary>
        <div class="acc-body">
          ${feats(g.prop, g.list)}
          ${g.note ? `<p class="hint">${g.note}</p>` : ''}
          ${g.prop === 'eye' ? `<p class="sub">Warna mata</p><div class="dots" id="irisSw">${dots(IRIS_COLORS)}</div>` : ''}
        </div>
      </details>`).join('')}`;

  $('#tab-scene').innerHTML = `
    <h4>Cahaya</h4>
    <div class="opts" id="lightChips">${LIGHT_PRESETS.map(p => `
      <button class="opt" data-id="${p.id}" aria-pressed="false"><i style="--c:${LIGHT_INFO[p.id][0]}"></i><span><b>${p.name}</b><small>${LIGHT_INFO[p.id][1]}</small></span></button>`).join('')}</div>
    <h4>Jubah salon</h4>
    <div class="opts" id="capeChips">${CAPES.map(c => `
      <button class="opt" data-id="${c.id}" aria-pressed="false"><i style="--c:${c.hex}"></i><span><b>${c.name}</b><small>${CAPE_INFO[c.id]}</small></span></button>`).join('')}</div>`;

  // ---------- ikon lingkaran: pilih kategori ----------
  const CAT_TAB = { rambut: 'tab-hair', suasana: 'tab-scene' };    // sisanya ada di tab-face
  const CAT_NAME = { rambut: 'Rambut', wajah: 'Wajah', mata: 'Mata dan alis', kulit: 'Warna kulit', kamera: 'Coba di wajahmu', suasana: 'Suasana' };
  const goCat = cat => {
    const tabId = CAT_TAB[cat] || 'tab-face';
    $$('.tab').forEach(t => { t.hidden = t.id !== tabId; });
    $$('#tab-face [data-cat]').forEach(el => { el.hidden = el.dataset.cat !== cat; });
    $$('#rail button').forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === cat));
    $('#catTitle').textContent = CAT_NAME[cat];
    $('.tabs-body').scrollTop = 0;
    $('#panel').classList.add('open');
  };
  $('#rail').addEventListener('click', e => { const b = e.target.closest('button'); if (b) goCat(b.dataset.cat); });
  goCat('rambut');

  // ---------- pilihan -> ubah look ----------
  const onClick = (sel, item, fn) => $(sel).addEventListener('click', e => {
    const b = e.target.closest(item);
    if (b) app.change(look => fn(look, b));
  });
  onClick('.styles', '.style', (l, b) => { l.style = b.dataset.id; });
  onClick('#hairSw', '.strip', (l, b) => { l.hairColor = +b.dataset.i; });
  onClick('#ombreSw', '.strip', (l, b) => { l.ombre = +b.dataset.i; });
  $('#noOmbre').addEventListener('click', () => app.change(l => { l.ombre = -1; }));
  onClick('#skinSw', '.dot', (l, b) => { l.skin = +b.dataset.i; });
  onClick('#irisSw', '.dot', (l, b) => { l.iris = +b.dataset.i; });
  FACE_GROUPS.forEach(g => onClick(`#${g.prop}Chips`, '.style', (l, b) => { l[g.prop] = b.dataset.id; }));
  onClick('#capeChips', '.opt', (l, b) => { l.cape = b.dataset.id; });
  onClick('#lightChips', '.opt', (l, b) => { l.light = b.dataset.id; });

  // acak: pilih satu dari tiap kelompok (warna kulit tidak ikut diacak)
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const spin = btn => { btn.classList.remove('rolling'); void btn.offsetWidth; btn.classList.add('rolling'); };
  $('#randFace').addEventListener('click', e => {
    spin(e.currentTarget);
    app.change(l => {
      l.face = pick(FACE_PRESETS).id; l.eye = pick(EYE_PRESETS).id; l.iris = Math.floor(Math.random() * IRIS_COLORS.length);
      l.brow = pick(BROW_PRESETS).id; l.nose = pick(NOSE_PRESETS).id; l.mouth = pick(MOUTH_PRESETS).id;
    });
  });
  $('#shuffleHair').addEventListener('click', e => {
    spin(e.currentTarget);
    app.change(l => {
      l.style = pick(STYLES.filter(s => s.id !== 'botak')).id;
      l.hairColor = Math.floor(Math.random() * HAIR_COLORS.length);
      l.ombre = Math.random() < 0.3 ? Math.floor(Math.random() * HAIR_COLORS.length) : -1;
    });
  });

  // ---------- preview warna saat mouse lewat (tanpa mengubah pilihan) ----------
  const tress = $('#tress');
  const setTress = (root, tip) => { tress.style.setProperty('--root', root); tress.style.setProperty('--tip', tip || root); };
  const hoverPreview = (sel, which) => {
    const box = $(sel);
    box.addEventListener('pointerover', e => {
      if (e.pointerType !== 'mouse') return;
      const b = e.target.closest('.strip'); if (!b) return;
      const i = +b.dataset.i;
      app.previewHair(i, which);
      $('#hairName').textContent = HAIR_COLORS[i].name;
      const l = app.look, cur = HAIR_COLORS[l.hairColor].hex, tip = l.ombre >= 0 ? HAIR_COLORS[l.ombre].hex : null;
      which === 'root' ? setTress(HAIR_COLORS[i].hex, tip) : setTress(cur, HAIR_COLORS[i].hex);
    });
    box.addEventListener('pointerleave', () => { app.endPreview(); refresh(app.look); });
  };
  hoverPreview('#hairSw', 'root');
  hoverPreview('#ombreSw', 'tip');

  // gaya: muat model saat mouse lewat, jadi klik terasa instan
  $('.styles').addEventListener('pointerover', e => {
    const b = e.target.closest('.style');
    if (b && b.dataset.id !== 'botak') app.hair.load(b.dataset.id).catch(() => {});
  });

  // ---------- kamera ----------
  const camBtns = $$('[data-cam]');
  const setCamActive = id => camBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.cam === id));
  const goCam = id => { app.cameraRig.setPreset(CAMERA_PRESETS.find(c => c.id === id)); setCamActive(id); };
  camBtns.forEach(b => b.addEventListener('click', () => goCam(b.dataset.cam)));
  app.cameraRig.controls.addEventListener('start', () => setCamActive(null));   // diseret manual = bukan preset lagi
  app.renderer.domElement.addEventListener('dblclick', () => goCam('depan'));

  $('#zoomIn').addEventListener('click', () => app.cameraRig.zoom(0.82));
  $('#zoomOut').addEventListener('click', () => app.cameraRig.zoom(1.22));
  const rot = $('#autoRot');
  rot.addEventListener('click', () => {
    const c = app.cameraRig.controls;
    c.autoRotate = !c.autoRotate;
    rot.setAttribute('aria-pressed', c.autoRotate);
    if (c.autoRotate) setCamActive(null);
  });
  app.cameraRig.onAutoStop = () => rot.setAttribute('aria-pressed', false);

  // ---------- nota: angka berguling + baris baru "tercetak" ----------
  let shown = 0, raf = 0, prevLines = new Set();
  const rollTo = target => {
    cancelAnimationFrame(raf);
    const from = shown, t0 = performance.now(), dur = reduceMotion ? 0 : 450;
    const step = now => {
      const t = dur ? Math.min(1, (now - t0) / dur) : 1;
      shown = from + (target - from) * (1 - Math.pow(1 - t, 3));
      $('#total').textContent = $('#slipTotal').textContent = rupiah(shown);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    if (from !== target && !reduceMotion) { const el = $('#total'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  };
  const renderLines = look => {
    const lines = priceLines(look);
    $('#lines').innerHTML = lines.map(l =>
      `<li class="${prevLines.has(l.label) ? '' : 'fresh'}"><span class="lbl">${l.label}</span><i class="lead"></i><b>${rupiah(l.price)}</b></li>`).join('');
    $('#slipEmpty').hidden = lines.length > 0;
    prevLines = new Set(lines.map(l => l.label));
  };
  const est = $('#estimate');
  const toggleSlip = open => {
    est.classList.toggle('expanded', open);
    $('#estToggle').setAttribute('aria-expanded', open);
  };
  $('#estToggle').addEventListener('click', () => toggleSlip(!est.classList.contains('expanded')));
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#estimate')) toggleSlip(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleSlip(false); });

  // ---------- tampilkan pilihan aktif + harga ----------
  function refresh(look) {
    const mark = (sel, active) => $$(sel).forEach(b => b.setAttribute('aria-pressed', active(b)));
    mark('.style', b => b.dataset.id === look.style);
    mark('#hairSw .strip', b => +b.dataset.i === look.hairColor);
    mark('#ombreSw .strip', b => +b.dataset.i === look.ombre);
    mark('#skinSw .dot', b => +b.dataset.i === look.skin);
    mark('#irisSw .dot', b => +b.dataset.i === look.iris);
    $('#noOmbre').setAttribute('aria-pressed', look.ombre < 0);
    FACE_GROUPS.forEach(g => mark(`#${g.prop}Chips .style`, b => b.dataset.id === look[g.prop]));
    mark('#capeChips .opt', b => b.dataset.id === look.cape);
    mark('#lightChips .opt', b => b.dataset.id === look.light);

    $('#styleDesc').textContent = describe.style(look).desc;
    $('#skinName').textContent = SKIN_TONES[look.skin].name;
    $('#hairName').textContent = HAIR_COLORS[look.hairColor].name + (look.ombre >= 0 ? ' ke ' + HAIR_COLORS[look.ombre].name : '');
    setTress(HAIR_COLORS[look.hairColor].hex, look.ombre >= 0 ? HAIR_COLORS[look.ombre].hex : null);
    FACE_GROUPS.forEach(g => { $(`[data-cur=${g.prop}]`).textContent = describe[g.prop](look); });

    renderLines(look);
    rollTo(totalPrice(look));
  }
  app.on((type, look) => { if (type === 'look') refresh(look); });
  refresh(app.look);

  // ---------- mode cermin kamera ----------
  const camBtn = $('#camBtn');
  app.faceCam.onStatus = s => { $('#camStatus').textContent = 'Status: ' + s; };
  camBtn.addEventListener('click', async () => {
    if (app.faceCam.active) app.faceCam.stop();
    else {
      try { await app.faceCam.start(); } catch { /* status sudah menjelaskan */ }
    }
    const on = app.faceCam.active;
    camBtn.textContent = on ? 'Matikan kamera' : 'Nyalakan kamera';
    camBtn.setAttribute('aria-pressed', on);
    $('.camcard').dataset.state = on ? 'on' : 'off';
    if (on) goCat('rambut');                         // kamera nyala: langsung ke pilihan rambut
    $('#info').hidden = true;
  });

  // tombol kembali: matikan kamera, balik ke salon 3D
  $('#backBtn').addEventListener('click', () => { if (app.faceCam.active) camBtn.click(); });

  // ---------- klik langsung di avatar: buka kategori yang sesuai ----------
  const pin = $('#pin');
  const KIND_CAT = { hair: 'rambut', face: 'wajah', cape: 'suasana' };
  app.on((type, p) => {
    if (type !== 'pick' || !KIND_CAT[p.kind]) return;
    goCat(KIND_CAT[p.kind]);
    const r = $('#stage').getBoundingClientRect();
    pin.hidden = true; void pin.offsetWidth;                 // lingkaran kecil di titik klik
    pin.style.left = p.x - r.left + 'px'; pin.style.top = p.y - r.top + 'px';
    pin.hidden = false;
  });

  // ---------- booking WhatsApp ----------
  const modal = $('#bookModal');
  const updateBooking = () => {
    const href = whatsappLink(app.look, $('#bkName').value.trim(), $('#bkWhen').value.trim());
    $('#bkGo').href = href;
    $('#bkPreview').textContent = decodeURIComponent(href.split('?text=')[1]);
  };
  $('#bookBtn').addEventListener('click', () => {
    updateBooking();
    toggleSlip(false);
    modal.showModal();
    const pre = $('#bkPreview'); pre.classList.remove('print'); void pre.offsetWidth; pre.classList.add('print');   // efek dicetak
  });
  $('#bkName').addEventListener('input', updateBooking);
  $('#bkWhen').addEventListener('input', updateBooking);
  $('#bkClose').addEventListener('click', () => modal.close());
  $('#bkNum').textContent = '+' + SALON.whatsapp;

  // ---------- laporan: pop-up di atas aplikasi ----------
  const report = $('#reportModal'), frame = $('#rpFrame');
  $('#aboutBtn').addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;   // tetap bisa dibuka di tab baru
    e.preventDefault();
    frame.src = 'laporan.html';                          // dimuat saat diklik, animasi amplop ikut main
    report.showModal();
  });
  $('#rpClose').addEventListener('click', () => report.close());
  report.addEventListener('click', e => { if (e.target === report) report.close(); });  // klik area gelap
  report.addEventListener('close', () => { frame.src = 'about:blank'; });
  addEventListener('message', e => { if (e.source === frame.contentWindow && e.data === 'tutup-laporan') report.close(); });

  // ---------- reset ----------
  $('#resetBtn').addEventListener('click', () => {
    if (app.faceCam.active) camBtn.click();          // keluar dari mode cermin
    app.change(l => Object.assign(l, defaultLook()));
    goCam('depan');
    goCat('rambut');
  });

  // panel di HP: ketuk atau geser handle untuk buka-tutup
  const handle = $('#panelHandle'); let y0 = null;
  handle.addEventListener('pointerdown', e => { y0 = e.clientY; });
  handle.addEventListener('pointerup', e => {
    if (y0 === null) return;
    const dy = e.clientY - y0; y0 = null;
    $('#panel').classList.toggle('open', Math.abs(dy) < 8 ? !$('#panel').classList.contains('open') : dy < 0);
  });

  // pintasan keyboard: panah kiri/kanan ganti gaya, atas/bawah ganti warna
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || modal.open || report.open) return;
    if (e.target.closest('input, textarea, select')) return;
    const dir = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!dir) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const i = STYLES.findIndex(s => s.id === app.look.style);
      app.change(l => { l.style = STYLES[(i + dir + STYLES.length) % STYLES.length].id; });
    } else if (!e.target.closest('.tabs-body')) {      // di dalam panel, panah atas/bawah tetap untuk scroll
      app.change(l => { l.hairColor = (l.hairColor + dir + HAIR_COLORS.length) % HAIR_COLORS.length; });
    } else return;
    e.preventDefault();
  });

  $('#hint').textContent = canHover
    ? 'Seret untuk memutar, scroll untuk zoom. Klik rambut atau wajah di avatar untuk langsung mengubahnya. Tombol panah kiri dan kanan ganti gaya.'
    : 'Seret untuk memutar, cubit untuk zoom. Ketuk rambut atau wajah di avatar untuk langsung mengubahnya.';

  // ---------- sapaan awal + isi nama ----------
  const welcome = $('#welcome'), wlName = $('#wlName');
  $('#wlSalon').textContent = SALON.name;
  let saved = ''; try { saved = localStorage.getItem('salonName') || ''; } catch { /* storage diblokir, abaikan */ }
  wlName.value = saved;
  const closeWelcome = name => {
    name = name.trim();
    $('#whoName').textContent = $('#who').title = name || 'Guest';   // chip nama di pojok atas
    if (name) {
      $('#bkName').value = name;
      try { localStorage.setItem('salonName', name); } catch { /* abaikan */ }
      $('#hint').textContent = `Hai ${name}! ` + $('#hint').textContent;
    }
    welcome.classList.add('gone');
    setTimeout(() => { welcome.hidden = true; }, 500);
  };
  $('#wlForm').addEventListener('submit', e => { e.preventDefault(); closeWelcome(wlName.value); });
  $('#wlSkip').addEventListener('click', () => closeWelcome(''));
  setTimeout(() => wlName.focus({ preventScroll: true }), 700);

  // petunjuk singkat di awal
  const hint = $('#hint');
  setTimeout(() => hint.classList.add('show'), 1200);
  setTimeout(() => hint.classList.remove('show'), 9500);
}
