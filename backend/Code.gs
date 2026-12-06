/**
 * LATIHAN TKA KELAS 6 MI HUSNAYAIN — Backend ujian online (Google Apps Script)
 * Adaptasi dari backend Latihan PSAS Kelas 6 (psas-tka2/Code.gs) milik Johan:
 *   - Proyek STANDALONE (bukan terikat sheet) — membuka DB via SpreadsheetApp.openById.
 *   - Login siswa memakai NISN + TOKEN per paket (tanpa password siswa / tiket sesi).
 *   - Tanpa tipe soal 'uraian' — semua butir (pg/bs/pgk) dinilai otomatis.
 *   - Kontrak API ringkas: info, daftar_paket, login, simpan, submit,
 *     guru, guru_paket_set, guru_unggah, guru_wa_tandai.
 *
 * Deploy > Aplikasi web:
 *   - Jalankan sebagai: Saya
 *   - Yang memiliki akses: Siapa saja
 *
 * Kunci jawaban, PIN guru, dan token paket tidak pernah dikirim ke HP siswa.
 * Sheet yang dibaca/ditulis: Pengaturan, Paket, Siswa, Soal, Status, Hasil
 * (tab + header sudah dibuat di DB; backend tidak membuat tab baru selain
 *  berjaga-jaga bila Status/Hasil belum ada).
 */

var TZ = 'Asia/Jakarta';
var SH = { PENGATURAN: 'Pengaturan', PAKET: 'Paket', SISWA: 'Siswa', SOAL: 'Soal', STATUS: 'Status', HASIL: 'Hasil' };
var PAKET_HDR = ['kode', 'nama', 'mapel', 'token', 'durasi_menit', 'status', 'catatan'];
var STATUS_HDR = ['nisn', 'nama', 'kelas', 'token', 'status', 'mulai_ms', 'mulai', 'selesai_ms', 'selesai', 'keluar', 'simpan_ms', 'jawaban_json', 'perangkat', 'paket'];
var HASIL_HDR = ['selesai', 'nisn', 'nama', 'kelas', 'nilai', 'skor', 'total_bobot', 'durasi_menit', 'keluar', 'terlambat', 'kode', 'jawaban_json', 'skor_json', 'paket', 'wa_dibuka'];
var DEFAULTS = {
  judul: 'LATIHAN TKA KELAS 6 MI HUSNAYAIN', pin_guru: '',
  folder_hasil: 'Hasil Latihan TKA Siswa', skor_kompleks: 'sebagian', tampilkan_nilai: 'ya'
};

/* ===================== Pintu masuk ===================== */

function doGet(e) {
  return json_({ ok: true, pesan: 'Backend Latihan TKA Kelas 6 aktif', judul: settings_().judul });
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Permintaan tidak valid.' });
  }
  try {
    var a = String(req.action || '');
    var res;
    if (a === 'info') res = aksiInfo_();
    else if (a === 'daftar_paket') res = aksiDaftarPaket_(req);
    else if (a === 'login') res = aksiLogin_(req);
    else if (a === 'simpan') res = aksiSimpan_(req);
    else if (a === 'submit') res = aksiSubmit_(req);
    else if (a === 'guru') res = aksiGuru_(req);
    else if (a === 'guru_paket_set') res = aksiGuruPaketSet_(req);
    else if (a === 'guru_unggah') res = aksiGuruUnggah_(req);
    else if (a === 'guru_wa_tandai') res = aksiGuruWaTandai_(req);
    else res = { ok: false, error: 'Aksi tidak dikenal.' };
    return json_(res);
  } catch (err) {
    return json_({ ok: false, error: 'Kesalahan server: ' + (err && err.message ? err.message : err) });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ===================== Util sheet ===================== */

var DB_ID = '1Du9iC4tgmnt_Toff2M5jxPJpwPzECYuttXK2zDhulp4'; // Sheet DB "Latihan TKA Kelas 6"
var _SS = null;
function ss_() { if (!_SS) _SS = SpreadsheetApp.openById(DB_ID); return _SS; }

function sheet_(name, hdr) {
  var s = ss_().getSheetByName(name);
  if (!s) {
    s = ss_().insertSheet(name);
    if (hdr) {
      s.getRange(1, 1, 1, hdr.length).setValues([hdr]).setFontWeight('bold');
      s.setFrozenRows(1);
      if (name === SH.STATUS || name === SH.HASIL) s.getRange(2, hdr.indexOf('nisn') + 1, 998, 1).setNumberFormat('@');
    }
  }
  return s;
}

function table_(name) {
  var s = ss_().getSheetByName(name);
  if (!s) return [];
  var v = s.getDataRange().getValues();
  if (v.length < 2) return [];
  var h = v[0].map(function (x) { return String(x).trim(); });
  var out = [];
  for (var i = 1; i < v.length; i++) {
    if (v[i].join('') === '') continue;
    var o = { _row: i + 1 };
    for (var j = 0; j < h.length; j++) o[h[j]] = v[i][j];
    out.push(o);
  }
  return out;
}

function nisn_(v) {
  var s = String(v == null ? '' : v).trim();
  if (/^\d{1,9}$/.test(s)) s = ('0000000000' + s).slice(-10); // angka 0 di depan yang hilang karena format sel
  return s;
}

function pk_(v) { return String(v == null ? '' : v).trim().toUpperCase(); }

function settings_() {
  var o = {};
  for (var k in DEFAULTS) o[k] = DEFAULTS[k];
  table_(SH.PENGATURAN).forEach(function (r) {
    var key = String(r.kunci).trim();
    if (key && r.nilai !== '' && r.nilai != null) o[key] = r.nilai;
  });
  o.pin_guru = String(o.pin_guru || '').trim();
  o.judul = String(o.judul || '');
  o.folder_hasil = String(o.folder_hasil || '').trim() || DEFAULTS.folder_hasil;
  ['tampilkan_nilai', 'skor_kompleks'].forEach(function (k) { o[k] = String(o[k]).trim().toLowerCase(); });
  return o;
}

/* ===================== Paket ===================== */

function paketAll_() {
  return table_(SH.PAKET).map(function (r) {
    var kode = pk_(r.kode);
    if (!kode) return null;
    var status = String(r.status || '').trim().toLowerCase();
    if (['draf', 'aktif', 'tutup', 'arsip'].indexOf(status) < 0) status = 'draf';
    return {
      kode: kode, nama: String(r.nama || kode), mapel: String(r.mapel || ''),
      token: String(r.token == null ? '' : r.token).trim(),
      durasi: Number(r.durasi_menit) || 0, status: status,
      catatan: String(r.catatan || ''), _row: r._row
    };
  }).filter(Boolean);
}

function cariPaket_(kode) {
  kode = pk_(kode);
  var all = paketAll_();
  for (var i = 0; i < all.length; i++) if (all[i].kode === kode) return all[i];
  return null;
}

function setPaketSel_(p, field, value, teks) {
  var s = ss_().getSheetByName(SH.PAKET);
  var h = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(function (x) { return String(x).trim(); });
  var c = h.indexOf(field);
  if (c < 0) { c = h.length; s.getRange(1, c + 1).setValue(field).setFontWeight('bold'); }
  var cell = s.getRange(p._row, c + 1);
  if (teks) cell.setNumberFormat('@');
  cell.setValue(value);
}

/* ===================== Soal ===================== */

function soalDari_(rows, kode) {
  kode = pk_(kode);
  return rows.filter(function (r) { return pk_(r.paket) === kode; }).map(function (r) {
    var opsi = [];
    for (var i = 1; i <= 5; i++) { var t = r['opsi' + i]; if (t !== '' && t != null) opsi.push(String(t)); }
    return {
      no: Number(r.no), tipe: String(r.tipe).trim().toLowerCase(), materi: String(r.materi || ''),
      soal: String(r.soal || ''), gambar: String(r.gambar || '').trim(), opsi: opsi,
      kunci: String(r.kunci).trim(), bobot: Number(r.bobot) || 1, pembahasan: String(r.pembahasan || '')
    };
  }).filter(function (q) { return q.no > 0; }).sort(function (a, b) { return a.no - b.no; });
}
function soal_(kode) { return soalDari_(table_(SH.SOAL), kode); }

function soalUntukSiswa_(soal) { // tanpa kunci, pembahasan, materi, bobot
  return soal.map(function (q) { return { no: q.no, tipe: q.tipe, soal: q.soal, gambar: q.gambar, opsi: q.opsi }; });
}

/* ===================== Penilaian (logika PSAS, disalin persis) ===================== */

/** Skor satu butir, 0..1. */
function nilaiButir_(q, ans, mode) {
  ans = (ans == null) ? '' : String(ans).trim();
  if (!ans) return 0;
  var key = String(q.kunci).trim().toUpperCase();
  var i;
  if (q.tipe === 'pg') return ans.toUpperCase() === key ? 1 : 0;
  if (q.tipe === 'pgk') {
    var K = {}, nk = 0, A = {}, benar = 0, salah = 0;
    key.split(/[,;\s]+/).forEach(function (x) { if (x) { K[x] = 1; nk++; } });
    ans.split(/[,;\s]+/).forEach(function (x) { if (x) A[x] = 1; });
    for (var a in A) { if (K[a]) benar++; else salah++; }
    if (mode === 'penuh') return (salah === 0 && benar === nk) ? 1 : 0;
    return Math.max(0, (benar - salah) / nk);
  }
  if (q.tipe === 'bs') {
    var k = key.split('-'), s = ans.toUpperCase().split('-'), ok = 0;
    for (i = 0; i < k.length; i++) if (s[i] === k[i]) ok++;
    if (mode === 'penuh') return ok === k.length ? 1 : 0;
    return ok / k.length;
  }
  return 0;
}

function nilaiSemua_(soal, jawaban, mode) {
  var skorJson = {}, skor = 0, total = 0;
  soal.forEach(function (q) {
    var s = nilaiButir_(q, jawaban[q.no], mode);
    skorJson[q.no] = Math.round(s * 1000) / 1000;
    skor += s * q.bobot;
    total += q.bobot;
  });
  return { skorJson: skorJson, skor: skor, total: total, nilai: total ? Math.round(skor / total * 1000) / 10 : 0 };
}

function kode_(nisn, ms) {
  var str = nisn + ':' + ms, h = 5381;
  for (var i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
  return h.toString(36).toUpperCase().slice(-6);
}

/* ===================== Status siswa (per paket) ===================== */

function fmt_(ms) { return ms ? Utilities.formatDate(new Date(ms), TZ, 'dd/MM/yyyy HH:mm:ss') : ''; }

function cariSiswa_(nisn) {
  nisn = nisn_(nisn);
  var all = table_(SH.SISWA);
  for (var i = 0; i < all.length; i++) if (nisn_(all[i].nisn) === nisn) return all[i];
  return null;
}

function bacaStatusBaris_(s, row) {
  var vals = s.getRange(row, 1, 1, STATUS_HDR.length).getValues()[0], st = {};
  STATUS_HDR.forEach(function (h, j) { st[h] = vals[j]; });
  st.nisn = nisn_(st.nisn); st.paket = pk_(st.paket);
  st.mulai_ms = Number(st.mulai_ms) || 0;
  st.selesai_ms = Number(st.selesai_ms) || 0;
  st.keluar = Number(st.keluar) || 0;
  st.simpan_ms = Number(st.simpan_ms) || 0;
  st.status = String(st.status || 'belum');
  return st;
}

/** Semua baris Status milik satu NISN: { KODE: ref } (satu kali baca kolom). */
function statusSiswa_(nisn) {
  var s = sheet_(SH.STATUS, STATUS_HDR), last = s.getLastRow(), out = {};
  if (last < 2) return { sheet: s, map: out };
  var nn = s.getRange(2, 1, last - 1, 1).getValues(), pp = s.getRange(2, STATUS_HDR.length, last - 1, 1).getValues();
  for (var i = 0; i < nn.length; i++) {
    if (nisn_(nn[i][0]) === nisn) { var st = bacaStatusBaris_(s, i + 2); out[st.paket] = { sheet: s, row: i + 2, st: st }; }
  }
  return { sheet: s, map: out };
}

function cariStatus_(nisn, kode) {
  var x = statusSiswa_(nisn);
  return x.map[kode] || { sheet: x.sheet, row: 0, st: null };
}

function tulisStatus_(ref, st) {
  st.mulai = fmt_(st.mulai_ms); st.selesai = fmt_(st.selesai_ms);
  var rowVals = STATUS_HDR.map(function (h) { return st[h] == null ? '' : st[h]; });
  if (ref.row) ref.sheet.getRange(ref.row, 1, 1, STATUS_HDR.length).setValues([rowVals]);
  else { ref.sheet.appendRow(rowVals); ref.row = ref.sheet.getLastRow(); }
}

function tanpaLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Nomor baris Hasil untuk nisn+paket (0 = belum ada). Kolom paket BUKAN kolom terakhir
 *  (wa_dibuka ada sesudahnya), jadi posisi kolom diambil dari HASIL_HDR. */
function cariHasilBaris_(hs, nisn, kode) {
  var last = hs.getLastRow();
  if (last < 2) return 0;
  var nn = hs.getRange(2, 2, last - 1, 1).getValues(), pp = hs.getRange(2, HASIL_HDR.indexOf('paket') + 1, last - 1, 1).getValues();
  for (var i = 0; i < nn.length; i++) if (nisn_(nn[i][0]) === nisn && pk_(pp[i][0]) === kode) return i + 2;
  return 0;
}

/* ===================== Aksi siswa ===================== */

function aksiInfo_() {
  return { ok: true, pesan: 'Backend Latihan TKA Kelas 6 aktif', judul: settings_().judul };
}

function aksiDaftarPaket_(req) {
  var nisn = nisn_(req.nisn);
  var siswa = cariSiswa_(nisn);
  if (!siswa) return { ok: false, error: 'NISN tidak ditemukan.' };
  var set = settings_();
  var refs = statusSiswa_(nisn).map;
  var hasilMap = {};
  table_(SH.HASIL).forEach(function (r) {
    if (nisn_(r.nisn) === nisn) hasilMap[pk_(r.paket)] = r;
  });
  var daftar = paketAll_().filter(function (p) { return p.status === 'aktif'; }).map(function (p) {
    var h = hasilMap[p.kode], ref = refs[p.kode], st = ref ? ref.st : null;
    var keadaan = h ? 'selesai' : (st && st.status === 'mengerjakan' ? 'mengerjakan' : 'belum');
    return {
      kode: p.kode, nama: p.nama, mapel: p.mapel, durasi_menit: p.durasi, keadaan: keadaan,
      nilai: (h && set.tampilkan_nilai === 'ya') ? Number(h.nilai) : null
    };
  });
  return {
    ok: true,
    siswa: { nama: String(siswa.nama), kelas: String(siswa.kelas), nisn: nisn },
    paket: daftar
  };
}

function aksiLogin_(req) {
  var nisn = nisn_(req.nisn), kode = pk_(req.pk);
  var siswa = cariSiswa_(nisn);
  if (!siswa) return { ok: false, error: 'NISN tidak ditemukan.' };
  var p = cariPaket_(kode);
  if (!p) return { ok: false, error: 'Paket tidak ditemukan.' };
  if (p.status !== 'aktif') return { ok: false, error: 'Paket ini belum dibuka. Hubungi guru.' };
  if (String(req.token == null ? '' : req.token).trim().toLowerCase() !== p.token.trim().toLowerCase())
    return { ok: false, error: 'Token salah. Periksa token dari guru.' };
  return tanpaLock_(function () {
    var hs = sheet_(SH.HASIL, HASIL_HDR);
    if (cariHasilBaris_(hs, nisn, kode)) return { ok: false, error: 'Kamu sudah mengumpulkan paket ini.' };
    var soal = soal_(kode);
    if (!soal.length) return { ok: false, error: 'Soal paket ini belum disiapkan. Hubungi guru.' };
    var ref = cariStatus_(nisn, kode), st = ref.st;
    if (st && st.status === 'selesai') return { ok: false, error: 'Kamu sudah mengumpulkan paket ini.' };
    if (!st) st = { nisn: nisn, nama: siswa.nama, kelas: siswa.kelas, status: 'belum', keluar: 0, jawaban_json: '{}', paket: kode };
    if (!st.mulai_ms) st.mulai_ms = Date.now();
    st.status = 'mengerjakan';
    st.token = String(req.token || '').trim();
    if (req.perangkat) st.perangkat = String(req.perangkat).slice(0, 120);
    tulisStatus_(ref, st);
    var jawaban = {};
    try { jawaban = JSON.parse(st.jawaban_json || '{}'); } catch (e) { jawaban = {}; }
    return {
      ok: true,
      siswa: { nama: String(siswa.nama), kelas: String(siswa.kelas), nisn: nisn },
      paket: { kode: p.kode, nama: p.nama, mapel: p.mapel, durasi_menit: p.durasi },
      soal: soalUntukSiswa_(soal),
      mulai_ms: st.mulai_ms,
      jawaban: jawaban
    };
  });
}

function aksiSimpan_(req) {
  var nisn = nisn_(req.nisn), kode = pk_(req.pk);
  return tanpaLock_(function () {
    var ref = cariStatus_(nisn, kode);
    if (!ref.st) return { ok: false, error: 'Sesi tidak ditemukan. Silakan masuk lagi.' };
    if (ref.st.status === 'selesai') return { ok: false, error: 'Paket ini sudah dikumpulkan.' };
    var st = ref.st;
    if (req.jawaban && typeof req.jawaban === 'object') st.jawaban_json = JSON.stringify(req.jawaban);
    st.simpan_ms = Date.now();
    tulisStatus_(ref, st);
    return { ok: true, simpan_ms: st.simpan_ms };
  });
}

function aksiSubmit_(req) {
  var nisn = nisn_(req.nisn), kode = pk_(req.pk);
  var siswa = cariSiswa_(nisn);
  if (!siswa) return { ok: false, error: 'NISN tidak ditemukan.' };
  var p = cariPaket_(kode);
  if (!p) return { ok: false, error: 'Paket tidak ditemukan.' };
  var set = settings_();
  return tanpaLock_(function () {
    var hs = sheet_(SH.HASIL, HASIL_HDR);
    if (cariHasilBaris_(hs, nisn, kode)) return { ok: false, error: 'Kamu sudah mengumpulkan paket ini.' };
    var ref = cariStatus_(nisn, kode), st = ref.st;
    var jawaban = (req.jawaban && typeof req.jawaban === 'object') ? req.jawaban : null;
    if (!jawaban) {
      jawaban = {};
      if (st) { try { jawaban = JSON.parse(st.jawaban_json || '{}'); } catch (e) { jawaban = {}; } }
    }
    var soal = soal_(kode);
    var h = nilaiSemua_(soal, jawaban, set.skor_kompleks);
    var now = Date.now();
    var mulaiMs = st && st.mulai_ms ? st.mulai_ms : now;
    var durasi = Number(req.durasi_menit);
    if (isNaN(durasi) || durasi < 0) durasi = Math.round((now - mulaiMs) / 600) / 100;
    var keluar = st ? (Number(st.keluar) || 0) : 0;
    var row = [fmt_(now), nisn, String(siswa.nama), String(siswa.kelas), h.nilai, Math.round(h.skor * 100) / 100, h.total, durasi, keluar, '', kode_(nisn, mulaiMs), JSON.stringify(jawaban), JSON.stringify(h.skorJson), kode, ''];
    hs.appendRow(row);
    if (!st) st = { nisn: nisn, nama: siswa.nama, kelas: siswa.kelas, keluar: keluar, paket: kode };
    st.status = 'selesai'; st.selesai_ms = now; st.jawaban_json = JSON.stringify(jawaban);
    if (!st.mulai_ms) st.mulai_ms = mulaiMs;
    tulisStatus_(ref, st);
    return {
      ok: true,
      nilai: set.tampilkan_nilai === 'ya' ? h.nilai : null,
      skor: Math.round(h.skor * 100) / 100,
      total_bobot: h.total,
      skor_json: h.skorJson
    };
  });
}

/* ===================== Aksi guru ===================== */

function gagalLogin_(kunci, reset) {
  var c = CacheService.getScriptCache();
  if (reset) { c.remove(kunci); return 0; }
  var n = Number(c.get(kunci) || 0) + 1;
  c.put(kunci, String(n), 600);
  return n;
}

function pinOk_(req) {
  var set = settings_();
  var c = CacheService.getScriptCache();
  if (Number(c.get('gagal_guru') || 0) >= 8) return { err: 'Terlalu banyak percobaan PIN. Tunggu 10 menit.' };
  if (!set.pin_guru || String(req.pin || '').trim() !== set.pin_guru) {
    gagalLogin_('gagal_guru');
    return { err: 'PIN salah.' };
  }
  gagalLogin_('gagal_guru', true);
  return { set: set };
}

/** Nomor WA -> format internasional tanpa plus (628xxxxxxxxxx). Kosong bila tidak valid. */
function waNorm_(v) {
  var s = String(v == null ? '' : v).split(/[\/,;]/)[0].replace(/\D/g, '');
  if (!s) return '';
  if (s.indexOf('62') === 0) { /* sudah internasional */ }
  else if (s.charAt(0) === '0') s = '62' + s.slice(1);
  else if (s.charAt(0) === '8') s = '62' + s;
  return /^62\d{8,13}$/.test(s) ? s : '';
}

function hasilDari_(raw, kode) {
  return raw.filter(function (r) { return pk_(r.paket) === kode; }).map(function (r) {
    var jawaban = {}, skor = {};
    try { jawaban = JSON.parse(r.jawaban_json || '{}'); } catch (e) {}
    try { skor = JSON.parse(r.skor_json || '{}'); } catch (e) {}
    return {
      nisn: nisn_(r.nisn), nama: String(r.nama), kelas: String(r.kelas), nilai: Number(r.nilai) || 0, skor: skor, jawaban: jawaban,
      selesai: String(r.selesai), durasi_menit: Number(r.durasi_menit) || 0, keluar: Number(r.keluar) || 0, terlambat: String(r.terlambat || '') === 'ya', kode: String(r.kode),
      wa_dibuka: Number(r.wa_dibuka) || 0
    };
  });
}

/** Analisis ringkas per butir: rata-rata fraksi skor (0..1) sebagai persen benar. */
function analisisRingkas_(soal, hasil) {
  var n = hasil.length;
  return soal.map(function (q) {
    var s = 0;
    hasil.forEach(function (h) { s += Number(h.skor[q.no]) || 0; });
    return { no: q.no, n: n, pct_benar: n ? Math.round(s / n * 1000) / 10 : 0 };
  });
}

function aksiGuru_(req) {
  var p = pinOk_(req);
  if (p.err) return { ok: false, error: p.err };
  var pakets = paketAll_();
  var paketList = pakets.map(function (pk) {
    return { kode: pk.kode, nama: pk.nama, mapel: pk.mapel, token: pk.token, durasi_menit: pk.durasi, status: pk.status, catatan: pk.catatan };
  });
  var sel = cariPaket_(req.pk) || pakets[0] || null;
  var soal = sel ? soal_(sel.kode) : [];
  var hasil = sel ? hasilDari_(table_(SH.HASIL), sel.kode) : [];
  var siswa = table_(SH.SISWA).map(function (s) {
    return { no: Number(s.no) || 0, nama: String(s.nama), kelas: String(s.kelas), nisn: nisn_(s.nisn), wa_ortu: String(s.wa_ortu || ''), wa: waNorm_(s.wa_ortu) };
  });
  return {
    ok: true,
    paket_list: paketList,
    soal: soal,
    hasil: hasil,
    siswa: siswa,
    analisis: analisisRingkas_(soal, hasil),
    pengaturan: { judul: p.set.judul, folder_hasil: p.set.folder_hasil, skor_kompleks: p.set.skor_kompleks, tampilkan_nilai: p.set.tampilkan_nilai }
  };
}

function aksiGuruPaketSet_(req) {
  var p = pinOk_(req);
  if (p.err) return { ok: false, error: p.err };
  var field = String(req.field || '').trim();
  if (['status', 'token', 'durasi_menit', 'nama', 'catatan'].indexOf(field) < 0)
    return { ok: false, error: 'Field tidak dikenal.' };
  return tanpaLock_(function () {
    var pk = cariPaket_(req.pk);
    if (!pk) return { ok: false, error: 'Paket tidak ditemukan.' };
    if (field === 'durasi_menit') setPaketSel_(pk, field, Number(req.value) || 0);
    else if (field === 'status') setPaketSel_(pk, field, String(req.value || '').trim().toLowerCase());
    else setPaketSel_(pk, field, String(req.value == null ? '' : req.value), field === 'token');
    return { ok: true };
  });
}

/** Pastikan sheet Hasil punya kolom wa_dibuka (epoch ms saat WA ortu dibuka guru; ditambahkan di kolom paling kanan bila belum ada). */
function kolomWaDibuka_(hs) {
  var lc = hs.getLastColumn(), h = hs.getRange(1, 1, 1, lc).getValues()[0].map(function (x) { return String(x).trim(); });
  var i = h.indexOf('wa_dibuka');
  if (i >= 0) return i + 1;
  hs.getRange(1, lc + 1).setValue('wa_dibuka').setFontWeight('bold');
  return lc + 1;
}

/** Tandai WA ortu sudah dibuka untuk hasil siswa (server-side, agar tanda ✓ sama di semua perangkat guru).
 *  req.items = [{nisn, pk, waktu?}]. Hanya menulis bila waktu lebih baru dari yang tersimpan. */
function aksiGuruWaTandai_(req) {
  var p = pinOk_(req);
  if (p.err) return { ok: false, error: p.err };
  var items = req.items || [];
  if (!items.length) return { ok: false, error: 'Tidak ada data penanda WA.' };
  return tanpaLock_(function () {
    var hs = sheet_(SH.HASIL, HASIL_HDR);
    var col = kolomWaDibuka_(hs), ok = 0;
    items.forEach(function (d) {
      var baris = cariHasilBaris_(hs, nisn_(d.nisn), pk_(d.pk));
      if (!baris) return;
      var w = Number(d.waktu) || Date.now();
      var lama = Number(hs.getRange(baris, col).getValue()) || 0;
      if (w > lama) { hs.getRange(baris, col).setValue(w); ok++; }
    });
    return { ok: true, ditandai: ok };
  });
}

/** Folder Drive tujuan PDF hasil (nama dari Pengaturan folder_hasil; dibuat bila belum ada). */
function folderHasil_() {
  var nama = String(settings_().folder_hasil || 'Hasil Latihan TKA Siswa').trim() || 'Hasil Latihan TKA Siswa';
  var it = DriveApp.getFoldersByName(nama);
  return it.hasNext() ? it.next() : DriveApp.createFolder(nama);
}

/** Terima PDF (base64) dari halaman guru, simpan ke Google Drive, kembalikan tautan "siapa saja yang memiliki tautan dapat melihat". */
function aksiGuruUnggah_(req) {
  var p = pinOk_(req);
  if (p.err) return { ok: false, error: p.err };
  var jenis = String(req.jenis || '');
  if (jenis !== 'hasil' && jenis !== 'peta') return { ok: false, error: 'Jenis berkas tidak dikenal.' };
  var b64 = String(req.base64 || '');
  if (!b64 || b64.length < 200) return { ok: false, error: 'Isi PDF kosong.' };
  if (b64.length > 38 * 1024 * 1024) return { ok: false, error: 'PDF terlalu besar. Pilih mode PDF "Ringkas".' };
  var kode = pk_(req.pk), siswa = cariSiswa_(req.nisn);
  if (!kode || !siswa) return { ok: false, error: 'Siswa atau paket tidak ditemukan.' };
  var nama = nisn_(siswa.nisn) + '_' + kode + '_' + jenis + '.pdf';
  try {
    var folder = folderHasil_();
    var lama = folder.getFilesByName(nama);
    while (lama.hasNext()) lama.next().setTrashed(true); // selalu pakai data terbaru
    var f = folder.createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'application/pdf', nama));
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return { ok: true, url: 'https://drive.google.com/file/d/' + f.getId() + '/view' };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan ke Google Drive: ' + (err && err.message ? err.message : err) + ' (jalankan fungsi izinkanDrive dari editor Apps Script, lalu terapkan versi baru).' };
  }
}

/** Jalankan SEKALI dari editor Apps Script (tombol Run) untuk mengizinkan akses Google Drive
 *  (dipakai saat guru mengirim PDF hasil ke WA ortu). Proyek standalone tidak punya menu sheet. */
function izinkanDrive() {
  var f = folderHasil_().createFolder('Uji');
  f.setTrashed(true);
}
