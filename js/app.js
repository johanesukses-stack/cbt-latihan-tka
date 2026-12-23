/* LATIHAN TKA KELAS 6 MI HUSNAYAIN — aplikasi siswa */
(function () {
  'use strict';
  var C = window.UJIAN_CONFIG || {};
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  /* ---------- util ---------- */
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /* Pecahan {a/b} dan campuran 1{a/b} dirender bertumpuk (pola PSAS) */
  function fmt(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\{(\d+)\/(\d+)\}/g, '<span class="frac"><span class="n">$1</span><span class="d">$2</span></span>').replace(/\n/g, '<br>'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hms(sec) { var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s); }
  function jamStr(ms) { var d = new Date(ms || Date.now()); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function numId(x) { return String(Math.round(Number(x) * 10) / 10).replace('.', ','); }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function show(id) { ['s-login', 's-paket', 's-konsep', 's-brief', 's-done'].forEach(function (x) { $('#' + x).hidden = (x !== id); }); $('#exam').hidden = true; window.scrollTo(0, 0); }
  function toast(msg, ms) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, ms || 2600); }
  function msg(el, text, kind) { el.hidden = !text; el.className = 'msg ' + (kind || 'err'); el.textContent = text || ''; }
  function kodePaket(p) { return (p && (p.kode || p.pk)) || ''; }
  function srcGambar(g) {
    g = String(g || '').trim();
    if (!g) return '';
    var dir = C.GAMBAR_DIR || 'gambar/';
    if (g.indexOf('http://') === 0 || g.indexOf('https://') === 0) return g;
    if (g.indexOf(dir) === 0) return g;
    if (dir !== 'gambar/' && g.indexOf('gambar/') === 0) return g;
    return dir + g;
  }
  function daftarGambar(q) { return String((q && q.gambar) || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean); }

  function api(action, data, timeout) {
    if (!C.API_URL || C.API_URL === 'GANTI_DENGAN_URL_EXEC_BARU') return Promise.reject(new Error('Alamat server belum diatur (js/config.js). Hubungi gurumu.'));
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var tm = setTimeout(function () { if (ctl) ctl.abort(); }, timeout || 25000);
    var body = {}; for (var k in (data || {})) body[k] = data[k]; body.action = action;
    return fetch(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined, redirect: 'follow' })
      .then(function (r) { clearTimeout(tm); return r.json(); })
      .catch(function (e) { clearTimeout(tm); throw new Error('Tidak bisa terhubung ke server. Periksa sinyal/Wi-Fi lalu coba lagi.'); });
  }

  /* ---------- state ---------- */
  var S = { info: {}, nisn: '', nama: '', kelas: '', paketList: [], pk: '', paket: null, soal: [], idx: 0, jawaban: {}, ragu: {}, mulaiMs: 0, endAt: 0, dirty: false, aktif: false, submitting: false, simpanMs: 0 };

  function applyInfo(i) {
    S.info = i || S.info;
    var j = S.info.judul || 'LATIHAN TKA KELAS 6 MI HUSNAYAIN';
    document.title = j;
    $$('[data-judul]').forEach(function (e) { e.textContent = j; });
    $$('[data-sub]').forEach(function (e) { e.textContent = S.info.pesan || 'Latihan persiapan TKA'; });
  }
  function kunciLokal() { return 'latihan_tka_jwb_' + S.nisn + '_' + S.pk; }

  /* ---------- masuk (NISN) ---------- */
  function initLogin() {
    show('s-login');
    $('#f-login').onsubmit = function (ev) {
      ev.preventDefault();
      var b = $('#b-login'), m = $('#m-login');
      var nisn = $('#nisn').value.replace(/\D/g, '');
      if (nisn.length < 8) return msg(m, 'NISN harus 10 angka.');
      msg(m, '');
      b.disabled = true; b.innerHTML = '<span class="spin"></span> Memeriksa…';
      api('daftar_paket', { nisn: nisn }).then(function (r) {
        b.disabled = false; b.textContent = 'Lihat Paket Latihan';
        if (!r.ok) return msg(m, r.error || r.pesan || 'NISN tidak ditemukan. Periksa lagi atau hubungi gurumu.');
        var sw = r.siswa || {};
        S.nisn = sw.nisn || nisn; S.nama = sw.nama || ''; S.kelas = sw.kelas || '';
        S.paketList = r.paket || [];
        store('latihan_tka_sesi', { nisn: S.nisn });
        tampilPaket();
      }).catch(function (e) { b.disabled = false; b.textContent = 'Lihat Paket Latihan'; msg(m, e.message); });
    };
    var sesi = store('latihan_tka_sesi');
    if (sesi && sesi.nisn) $('#nisn').value = sesi.nisn;
  }

  /* ---------- daftar paket ---------- */
  function labelKeadaan(p) {
    if (p.keadaan === 'mengerjakan') return 'Sedang mengerjakan · lanjutkan';
    if (p.keadaan === 'selesai') return 'Sudah selesai';
    return 'Belum dikerjakan';
  }
  function tampilPaket() {
    $('#pl-nama').textContent = S.nama; $('#pl-kelas').textContent = 'Kelas ' + S.kelas + ' · NISN ' + S.nisn;
    var box = $('#pl-list'); box.innerHTML = '';
    $('#pl-count').textContent = S.paketList.length + ' paket latihan tersedia';
    if (!S.paketList.length) box.innerHTML = '<div class="msg info">Belum ada paket latihan yang dibuka. Hubungi gurumu.</div>';
    S.paketList.forEach(function (p, n) {
      var kode = kodePaket(p), selesai = p.keadaan === 'selesai';
      var b = document.createElement('button'); b.type = 'button';
      b.className = 'pk' + (p.keadaan === 'mengerjakan' ? ' pk-lanjut' : '') + (selesai ? ' pk-selesai' : '');
      b.disabled = selesai;
      var nilaiHtml = (selesai && p.nilai != null) ? '<span class="pk-nilai">Nilai: ' + numId(p.nilai) + '</span>' : '';
      b.innerHTML = '<span class="pk-no">' + (n + 1) + '</span>'
        + '<span class="pk-tx"><b>' + esc(p.nama || kode) + '</b>'
        + '<span class="pk-meta">' + esc(p.mapel || '') + ' · ' + (p.durasi_menit || '-') + ' menit</span>'
        + '<span class="pk-st">' + esc(labelKeadaan(p)) + '</span>' + nilaiHtml + '</span>'
        + '<span class="pk-go" aria-hidden="true">' + (selesai ? '' : '›') + '</span>';
      b.onclick = function () { if (!b.disabled) { if (KONSEP[kode] && p.keadaan !== 'mengerjakan') tampilKonsep(p); else mintaToken(p); } };
      box.appendChild(b);
    });
    msg($('#m-paket'), '');
    $('#b-pl-batal').onclick = function () { S.nisn = ''; S.paketList = []; show('s-login'); };
    show('s-paket');
  }
  function segarkanPaket() {
    return api('daftar_paket', { nisn: S.nisn }).then(function (r) {
      if (r.ok) { S.paketList = r.paket || S.paketList; if (r.siswa) { S.nama = r.siswa.nama || S.nama; S.kelas = r.siswa.kelas || S.kelas; } }
      tampilPaket();
    }).catch(function () { tampilPaket(); });
  }


  /* ---------- belajar konsep sebelum berlatih ---------- */
  function barPecahan(total, arsir, label) {
    var sel = '';
    for (var i = 0; i < total; i++) sel += '<span class="kp-sel' + (i < arsir ? ' on' : '') + '"></span>';
    return '<div class="kp-bar" role="img" aria-label="' + esc(label) + '">' + sel + '</div>';
  }
  var KONSEP = {
    'MTK-PECAHAN': {
      judul: 'Belajar Konsep: Pecahan Bagian–Utuh',
      isi: function () {
        return ''
        + '<div class="kp-bab"><h3>1. Pecahan adalah bagian dari utuh</h3>'
        + '<p>Utuh dibagi menjadi beberapa bagian yang <b>sama besar</b>. Pecahan menunjukkan berapa bagian yang diambil dari utuh itu.</p>'
        + barPecahan(4, 3, 'Tiga dari empat bagian sama besar diarsir')
        + '<p class="kp-contoh">Gambar di atas: utuh dibagi 4 bagian sama besar, 3 bagian diarsir. Ditulis {3/4}, dibaca <b>tiga per empat</b>.</p>'
        + '<ul><li>Angka di atas garis disebut <b>pembilang</b>: banyak bagian yang diambil.</li>'
        + '<li>Angka di bawah garis disebut <b>penyebut</b>: banyak seluruh bagian sama besar.</li>'
        + '<li>Kalau bagiannya <b>tidak sama besar</b>, gambar itu belum bisa langsung dibaca sebagai pecahan.</li></ul>'
        + '<div class="kp-main"><p class="kp-main-judul">Coba sendiri: ubah-ubah pecahannya</p>'
        + '<div id="kp-w1-bar" class="kp-bar kp-bar-besar"></div>'
        + '<p class="kp-w1-teks" id="kp-w1-teks"></p>'
        + '<div class="kp-tombol"><button type="button" data-w1="penyebut-">Penyebut −</button><button type="button" data-w1="penyebut+">Penyebut +</button><button type="button" data-w1="arsir-">Arsir −</button><button type="button" data-w1="arsir+">Arsir +</button></div></div></div>'

        + '<div class="kp-bab"><h3>2. Pecahan senilai</h3>'
        + '<p>Pecahan senilai artinya nilainya sama, hanya cara menulisnya berbeda. Pembilang dan penyebut dikali atau dibagi bilangan yang sama.</p>'
        + barPecahan(2, 1, 'Satu dari dua bagian diarsir') + barPecahan(4, 2, 'Dua dari empat bagian diarsir') + barPecahan(8, 4, 'Empat dari delapan bagian diarsir')
        + '<p class="kp-contoh">{1/2} = {2/4} = {4/8}. Bagian yang diarsir sama luasnya.</p>'
        + '<p class="kp-contoh">Menyederhanakan: {12/18} dibagi 6 menjadi {2/3}.</p>'
        + '<div class="kp-main"><p class="kp-main-judul">Lihat animasinya: tiap bagian dibagi dua, nilainya tetap</p>'
        + '<div id="kp-w2-bar" class="kp-bar kp-bar-besar"></div>'
        + '<p class="kp-w1-teks" id="kp-w2-teks"></p>'
        + '<div class="kp-tombol"><button type="button" id="kp-w2-btn">Bagi tiap bagian jadi 2</button><button type="button" id="kp-w2-ulang">Ulangi</button></div></div></div>'

        + '<div class="kp-bab"><h3>3. Pecahan dari suatu jumlah</h3>'
        + '<p>Untuk mencari pecahan dari suatu jumlah: <b>bagi jumlah dengan penyebut, lalu kali pembilang</b>.</p>'
        + '<p class="kp-contoh">Contoh: {3/4} dari 20 kelereng. 20 : 4 = 5, lalu 5 × 3 = <b>15 kelereng</b>.</p>'
        + '<p>Sebaliknya, kalau bagiannya diketahui dan utuhnya ditanya: <b>bagi bagian dengan pembilang, lalu kali penyebut</b>.</p>'
        + '<p class="kp-contoh">Contoh: {3/4} dari seutas tali adalah 18 meter. 18 : 3 = 6, lalu 6 × 4 = <b>24 meter</b> panjang seluruh tali.</p>'
        + '<div class="kp-main"><p class="kp-main-judul">Lihat gambarnya: {3/4} dari 20 kelereng</p>'
        + '<div id="kp-w3" class="kp-kelereng"></div>'
        + '<p class="kp-w1-teks" id="kp-w3-teks">20 kelereng dibagi 4 kelompok sama besar, tiap kelompok 5.</p>'
        + '<div class="kp-tombol"><button type="button" id="kp-w3-btn">Ambil 3 kelompok</button><button type="button" id="kp-w3-ulang">Ulangi</button></div></div></div>'

        + '<div class="kp-bab"><h3>4. Menjumlah dan mengurang pecahan</h3>'
        + '<ul><li>Penyebut sama: jumlahkan pembilangnya saja. {2/7} + {3/7} = {5/7}.</li>'
        + '<li>Penyebut berbeda: samakan dulu penyebutnya. {1/2} + {1/4} = {2/4} + {1/4} = {3/4}.</li>'
        + '<li>Sisa atau selisih memakai cara yang sama, lalu dikurang.</li></ul></div>'

        + '<div class="kp-bab"><h3>5. Pecahan, desimal, dan persen itu bersaudara</h3>'
        + '<p class="kp-contoh">{1/2} = 0,5 = 50% &nbsp;·&nbsp; {1/4} = 0,25 = 25% &nbsp;·&nbsp; {3/4} = 0,75 = 75%</p>'
        + '<p>0,35 dibaca tiga puluh lima per seratus, jadi 0,35 = {35/100} = {7/20}.</p></div>'

        + '<div class="kp-bab kp-cek"><h3>Cek paham dulu</h3>'
        + '<p>1. Utuh dibagi 5 bagian sama besar, 2 diarsir. Pecahannya?</p>'
        + '<p>2. Berapa {2/3} dari 18?</p>'
        + '<p>3. {1/3} + {1/6} = ?</p>'
        + '<details><summary>Ketuk untuk melihat jawaban</summary>'
        + '<p>1. {2/5} &nbsp;·&nbsp; 2. 18 : 3 = 6, 6 × 2 = 12 &nbsp;·&nbsp; 3. {2/6} + {1/6} = {3/6} = {1/2}</p></details></div>';
      }
    }
  };

  function fracHtml(a, b) { return '<span class="frac"><span class="n">' + a + '</span><span class="d">' + b + '</span></span>'; }
  function initKonsepPecahan() {
    var penyebut = 4, arsir = 3;
    function gambarW1() {
      var bar = $('#kp-w1-bar'); if (!bar) return;
      var html = '';
      for (var i = 0; i < penyebut; i++) html += '<span class="kp-sel' + (i < arsir ? ' on' : '') + '"></span>';
      bar.innerHTML = html;
      $('#kp-w1-teks').innerHTML = 'Utuh dibagi <b>' + penyebut + '</b> bagian sama besar, <b>' + arsir + '</b> diarsir → ' + fracHtml(arsir, penyebut);
    }
    $$('[data-w1]').forEach(function (btn) {
      btn.onclick = function () {
        var a = btn.dataset.w1;
        if (a === 'penyebut+' && penyebut < 10) penyebut++;
        if (a === 'penyebut-' && penyebut > 2) { penyebut--; if (arsir > penyebut) arsir = penyebut; }
        if (a === 'arsir+' && arsir < penyebut) arsir++;
        if (a === 'arsir-' && arsir > 0) arsir--;
        gambarW1();
      };
    });
    gambarW1();

    var tahap = 0;
    function gambarW2() {
      var total = Math.pow(2, tahap + 1), on = total / 2, html = '';
      for (var i = 0; i < total; i++) html += '<span class="kp-sel' + (i < on ? ' on' : '') + '"></span>';
      var bar = $('#kp-w2-bar'); if (!bar) return;
      bar.innerHTML = html;
      $('#kp-w2-teks').innerHTML = fracHtml(on, total) + ' &nbsp;luas arsirnya tetap setengah utuh';
      $('#kp-w2-btn').disabled = tahap >= 3;
      $('#kp-w2-btn').textContent = tahap >= 3 ? 'Sudah paling kecil' : 'Bagi tiap bagian jadi 2';
    }
    var b2 = $('#kp-w2-btn'); if (b2) b2.onclick = function () { if (tahap < 3) { tahap++; gambarW2(); } };
    var u2 = $('#kp-w2-ulang'); if (u2) u2.onclick = function () { tahap = 0; gambarW2(); };
    gambarW2();

    function gambarW3(ambil) {
      var box = $('#kp-w3'); if (!box) return;
      var html = '';
      for (var g = 0; g < 4; g++) {
        html += '<span class="kp-grup' + (ambil && g < 3 ? ' on' : '') + '">';
        for (var i = 0; i < 5; i++) html += '<span class="kp-bola"></span>';
        html += '</span>';
      }
      box.innerHTML = html;
      $('#kp-w3-teks').innerHTML = ambil
        ? '3 kelompok diambil: 3 × 5 = <b>15 kelereng</b>. Jadi ' + fracHtml(3, 4) + ' dari 20 adalah 15.'
        : '20 kelereng dibagi 4 kelompok sama besar, tiap kelompok 5.';
    }
    var b3 = $('#kp-w3-btn'); if (b3) b3.onclick = function () { gambarW3(true); };
    var u3 = $('#kp-w3-ulang'); if (u3) u3.onclick = function () { gambarW3(false); };
    gambarW3(false);
  }
  function tampilKonsep(p) {
    var k = KONSEP[kodePaket(p)]; if (!k) return mintaToken(p);
    $('#kp-judul').textContent = k.judul;
    $('#kp-siswa').textContent = S.nama + ' · Kelas ' + S.kelas;
    $('#kp-isi').innerHTML = k.isi().replace(/\{(\d+)\/(\d+)\}/g, '<span class="frac"><span class="n">$1</span><span class="d">$2</span></span>');
    if (kodePaket(p) === 'MTK-PECAHAN') initKonsepPecahan();
    $('#b-kp-lanjut').onclick = function () { mintaToken(p); };
    $('#b-kp-batal').onclick = function () { show('s-paket'); };
    show('s-konsep');
  }

  /* ---------- modal token & login paket ---------- */
  function layer(html, opts) {
    var L = $('#layer'); L.innerHTML = '<div class="ov' + (opts && opts.center ? ' c' : '') + '"><div class="pn">' + html + '</div></div>';
    var ov = L.firstChild; if (!(opts && opts.sticky)) ov.addEventListener('click', function (e) { if (e.target === ov) tutupLayer(); });
    return L;
  }
  function tutupLayer() { $('#layer').innerHTML = ''; }

  function mintaToken(p) {
    var kode = kodePaket(p);
    var L = layer('<h3>Masukkan Token</h3>'
      + '<p style="font-size:14.5px;color:var(--muted)">Paket <b>' + esc(p.nama || kode) + '</b>' + (p.mapel ? ' · ' + esc(p.mapel) : '') + '. Token diberikan oleh gurumu.</p>'
      + '<label class="f" for="m-token">Token paket</label>'
      + '<input class="inp" id="m-token" autocomplete="off" autocapitalize="characters" placeholder="Contoh: AB12CD" style="text-transform:uppercase">'
      + '<div id="m-token-msg" class="msg" hidden></div>'
      + '<div style="height:14px"></div><button class="btn" id="m-token-ok">Masuk Paket</button>'
      + '<div style="height:8px"></div><button class="btn line" id="m-token-no">Batal</button>', { center: true });
    var inp = $('#m-token', L); inp.focus();
    $('#m-token-no', L).onclick = tutupLayer;
    function kirim() {
      var token = inp.value.trim();
      var mm = $('#m-token-msg', L);
      if (!token) return msg(mm, 'Token masih kosong.');
      var btn = $('#m-token-ok', L); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Memeriksa…';
      api('login', { nisn: S.nisn, pk: kode, token: token }, 30000).then(function (r) {
        btn.disabled = false; btn.textContent = 'Masuk Paket';
        if (!r.ok) return msg(mm, r.error || r.pesan || 'Token salah. Periksa lagi token dari gurumu.');
        tutupLayer();
        initBrief(p, r);
      }).catch(function (e) { btn.disabled = false; btn.textContent = 'Masuk Paket'; msg(mm, e.message); });
    }
    $('#m-token-ok', L).onclick = kirim;
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') kirim(); });
  }

  /* ---------- petunjuk ---------- */
  function initBrief(p, r) {
    var pk = r.paket || {};
    S.pk = pk.kode || pk.pk || kodePaket(p);
    S.paket = { kode: S.pk, nama: pk.nama || p.nama || S.pk, mapel: pk.mapel || p.mapel || '', durasi_menit: pk.durasi_menit || p.durasi_menit || 90 };
    if (r.siswa) { S.nama = r.siswa.nama || S.nama; S.kelas = r.siswa.kelas || S.kelas; S.nisn = r.siswa.nisn || S.nisn; }
    S.soal = (r.soal || []).slice().sort(function (a, b) { return (a.no || 0) - (b.no || 0); });
    S.mulaiMs = Number(r.mulai_ms) || Date.now();
    /* pulihkan jawaban: gabung jawaban server + cadangan lokal (server didahulukan) */
    var lokal = store(kunciLokal()) || {};
    var srv = r.jawaban || {}, lk = lokal.jawaban || {};
    S.jawaban = {}; S.ragu = lokal.ragu || {};
    S.soal.forEach(function (q) { var a = srv[q.no] != null && srv[q.no] !== '' ? srv[q.no] : lk[q.no]; if (a != null && a !== '') S.jawaban[q.no] = a; });
    S.idx = Math.min(lokal.idx || 0, Math.max(0, S.soal.length - 1));
    $('#br-paket').textContent = S.paket.nama;
    $('#br-siswa').textContent = S.nama + ' · Kelas ' + S.kelas;
    $('#br-mapel').textContent = S.paket.mapel || '-';
    $('#br-durasi').textContent = S.paket.durasi_menit + ' menit';
    $('#br-jumlah').textContent = S.soal.length + ' soal';
    msg($('#m-brief'), '');
    $('#b-batal').onclick = function () { show('s-paket'); };
    $('#b-mulai').onclick = function () { mulaiUjian(); };
    show('s-brief');
    prapemuat();
  }
  function prapemuat() {
    var urls = []; S.soal.forEach(function (q) { daftarGambar(q).forEach(function (g) { urls.push(srcGambar(g)); }); });
    var i = 0; (function next() { if (i >= urls.length) return; var im = new Image(); im.onload = im.onerror = next; im.src = urls[i++]; })();
  }

  /* ---------- tampilan ujian ---------- */
  var timerId = 0, saveId = 0;
  function mulaiUjian() {
    if (!S.soal.length) { msg($('#m-brief'), 'Soal belum tersedia. Hubungi gurumu.'); return; }
    S.aktif = true; S.submitting = false; S.dirty = false;
    S.endAt = S.mulaiMs + (Number(S.paket.durasi_menit) || 90) * 60000;
    if (S.endAt <= Date.now()) S.endAt = Date.now() + (Number(S.paket.durasi_menit) || 90) * 60000;
    $$('main').forEach(function (m) { m.hidden = true; });
    $('#exam').hidden = false;
    $('#x-paket').textContent = S.paket.nama;
    $('#x-siswa').textContent = S.nama + ' · Kelas ' + S.kelas;
    $('#x-prev').onclick = function () { pindah(-1); };
    $('#x-next').onclick = function () { if (S.idx >= S.soal.length - 1) panelDaftar(); else pindah(1); };
    $('#x-ragu').onclick = function () { var no = nomorSekarang(); if (S.ragu[no]) delete S.ragu[no]; else S.ragu[no] = 1; cadangkan(); S.dirty = true; renderBar(); };
    $('#x-list').onclick = panelDaftar;
    renderSoal(); tick();
    clearInterval(timerId); timerId = setInterval(tick, 500);
    clearInterval(saveId); saveId = setInterval(function () { if (S.dirty) simpan(); }, (C.SIMPAN_TIAP_DETIK || 20) * 1000);
    setSave('ok');
  }
  function nomorSekarang() { return S.soal[S.idx].no; }
  function soalSekarang() { return S.soal[S.idx]; }

  function status(q) {
    var v = S.jawaban[q.no];
    if (v == null || v === '') return 'none';
    if (q.tipe === 'bs') { var p = String(v).split('-'), n = 0; for (var i = 0; i < (q.opsi || []).length; i++) if (p[i] === 'B' || p[i] === 'S') n++; return n === 0 ? 'none' : (n === (q.opsi || []).length ? 'done' : 'part'); }
    return 'done';
  }
  function hitung() { var d = 0, p = 0, r = 0; S.soal.forEach(function (q) { var s = status(q); if (s === 'done') d++; else if (s === 'part') p++; if (S.ragu[q.no]) r++; }); return { done: d, part: p, ragu: r, none: S.soal.length - d - p }; }

  function renderBar() {
    var n = S.soal.length, c = hitung();
    $('#x-no').textContent = 'Soal ' + (S.idx + 1) + '/' + n;
    $('#x-prog').style.width = ((c.done + c.part * 0.5) / n * 100) + '%';
    $('#x-count').textContent = c.done + ' dari ' + n + ' terjawab';
    $('#x-prev').disabled = S.idx === 0;
    $('#x-next').textContent = S.idx >= n - 1 ? 'Daftar ▶' : 'Berikutnya ▶';
    var rg = $('#x-ragu'), on = !!S.ragu[nomorSekarang()];
    rg.classList.toggle('on', on); rg.textContent = on ? '✓ Ditandai' : 'Tandai';
    renderSide();
  }
  function kelasGrid(q, pos) {
    var s = status(q);
    return (s === 'done' ? 'a' : s === 'part' ? 'p' : '') + (S.ragu[q.no] ? ' r' : '') + (pos === S.idx ? ' cur' : '');
  }
  function renderSide() {
    var side = $('#x-side'); if (!side) return;
    var c = hitung(), y = side.scrollTop;
    var g = S.soal.map(function (q, pos) { return '<button data-p="' + pos + '" aria-label="Soal ' + (pos + 1) + '" class="' + kelasGrid(q, pos) + '">' + (pos + 1) + '</button>'; }).join('');
    side.innerHTML = '<h3>Navigasi Soal</h3>'
      + '<div class="legend"><span class="a"><i></i>Terjawab</span><span class="p"><i></i>Sebagian</span><span class="r"><i></i>Ditandai</span><span><i></i>Belum</span></div>'
      + '<div class="grid">' + g + '</div>'
      + '<p class="side-sum">Terjawab ' + c.done + ' · Sebagian ' + c.part + ' · Ditandai ' + c.ragu + ' · Belum ' + c.none + '</p>'
      + '<button class="btn" id="s-kumpul">Kumpulkan Jawaban</button>';
    side.scrollTop = y;
    $$('.grid button', side).forEach(function (b) { b.onclick = function () { S.idx = +b.dataset.p; cadangkan(); renderSoal(); }; });
    $('#s-kumpul').onclick = konfirmasiKumpul;
    var cb = $('.grid .cur', side); if (cb && cb.scrollIntoView) { try { cb.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }

  function renderSoal() {
    var q = soalSekarang(), main = $('#x-main'), html = '';
    var tipeTxt = q.tipe === 'pg' ? 'Pilih satu jawaban' : q.tipe === 'pgk' ? 'Pilih semua yang benar' : 'Tentukan Benar atau Salah';
    html += '<article class="qcard"><div class="qhead"><span class="qno">Soal ' + (S.idx + 1) + '</span><span class="badge' + (q.tipe === 'pgk' ? ' k' : '') + '">' + tipeTxt + '</span></div>';
    var bagian = String(q.soal || '').split('[GAMBAR]');
    html += '<p class="qtext">' + fmt(bagian[0]) + '</p>';
    var gs = daftarGambar(q);
    gs.forEach(function (g, i) {
      html += '<div class="qimgs"><img data-g="' + esc(g) + '" src="' + srcGambar(g) + '" alt="Gambar soal ' + (S.idx + 1) + '"></div>';
      if (i === 0) html += '<p class="zoomhint">Ketuk gambar untuk memperbesar.</p>';
      if (i + 1 < bagian.length && String(bagian[i + 1]).trim()) html += '<p class="qtext">' + fmt(bagian[i + 1]) + '</p>';
    });
    for (var j = gs.length + 1; j < bagian.length; j++) {
      if (String(bagian[j]).trim()) html += '<p class="qtext">' + fmt(bagian[j]) + '</p>';
    }
    var v = S.jawaban[q.no] || '';
    if (q.tipe === 'pg') {
      html += (q.opsi || []).map(function (o, i) { var L = 'ABCDE'.charAt(i); return '<button class="opt' + (v === L ? ' on' : '') + '" data-v="' + L + '"><span class="m">' + L + '</span><span class="tx">' + fmt(o) + '</span></button>'; }).join('');
    } else if (q.tipe === 'pgk') {
      var sel = v ? String(v).split(',') : [];
      html += (q.opsi || []).map(function (o, i) { var k = String(i + 1); return '<button class="opt sq' + (sel.indexOf(k) >= 0 ? ' on' : '') + '" data-v="' + k + '"><span class="m">' + (sel.indexOf(k) >= 0 ? '✓' : k) + '</span><span class="tx">' + fmt(o) + '</span></button>'; }).join('');
    } else {
      var parts = v ? String(v).split('-') : [];
      html += (q.opsi || []).map(function (o, i) {
        var a = parts[i];
        return '<div class="bsrow"><p>' + (i + 1) + '. ' + fmt(o) + '</p><div class="tg" data-i="' + i + '"><button class="b' + (a === 'B' ? ' on' : '') + '" data-v="B">Benar</button><button class="s' + (a === 'S' ? ' on' : '') + '" data-v="S">Salah</button></div></div>';
      }).join('');
    }
    html += '</article>';
    main.innerHTML = html; main.scrollTop = 0;
    $$('.qimgs img', main).forEach(function (im) {
      im.onclick = function () { zoom(im.src); };
      im.onerror = function () { var g = im.dataset.g; var b = document.createElement('button'); b.className = 'btn sec'; b.textContent = 'Gambar gagal dimuat. Ketuk untuk memuat ulang.'; b.onclick = function () { im.src = srcGambar(g) + '?r=' + Date.now(); b.replaceWith(im); }; im.replaceWith(b); };
    });
    $$('.opt', main).forEach(function (b) { b.onclick = function () { jawab(q, b.dataset.v); }; });
    $$('.tg button', main).forEach(function (b) { b.onclick = function () { jawabBS(q, +b.parentNode.dataset.i, b.dataset.v); }; });
    renderBar();
  }

  function setJawab(q, val) {
    if (val === '' || val == null) delete S.jawaban[q.no]; else S.jawaban[q.no] = val;
    S.dirty = true; cadangkan(); setSave('p');
  }
  function jawab(q, v) {
    if (q.tipe === 'pg') setJawab(q, S.jawaban[q.no] === v ? '' : v);
    else { var sel = S.jawaban[q.no] ? String(S.jawaban[q.no]).split(',') : []; var i = sel.indexOf(v); if (i >= 0) sel.splice(i, 1); else sel.push(v); sel.sort(function (a, b) { return a - b; }); setJawab(q, sel.join(',')); }
    var y = $('#x-main').scrollTop; renderSoal(); $('#x-main').scrollTop = y;
  }
  function jawabBS(q, i, v) {
    var p = String(S.jawaban[q.no] || '').split('-'); while (p.length < (q.opsi || []).length) p.push('_');
    p = p.map(function (x) { return x === 'B' || x === 'S' ? x : '_'; });
    p[i] = p[i] === v ? '_' : v;
    setJawab(q, p.every(function (x) { return x === '_'; }) ? '' : p.join('-'));
    var y = $('#x-main').scrollTop; renderSoal(); $('#x-main').scrollTop = y;
  }
  function pindah(d) { var n = S.idx + d; if (n < 0 || n >= S.soal.length) return; S.idx = n; cadangkan(); renderSoal(); }

  /* ---------- simpan otomatis ---------- */
  function cadangkan() { store(kunciLokal(), { jawaban: S.jawaban, ragu: S.ragu, idx: S.idx, mulaiMs: S.mulaiMs }); }
  function setSave(k) {
    var d = $('#x-dot'), t = $('#x-save'); if (!d) return;
    d.className = 'dot' + (k === 'p' ? ' p' : k === 'x' ? ' x' : '');
    t.textContent = k === 'p' ? 'Menyimpan…' : k === 'x' ? 'Offline — aman di HP ini' : 'Tersimpan otomatis ' + jamStr(S.simpanMs || Date.now());
  }
  function simpan() {
    if (!S.aktif || S.submitting) return Promise.resolve();
    S.dirty = false; setSave('p');
    return api('simpan', { nisn: S.nisn, pk: S.pk, jawaban: S.jawaban }, 20000).then(function (r) {
      if (!r.ok) { S.dirty = true; return setSave('x'); }
      S.simpanMs = Number(r.simpan_ms) || Date.now();
      setSave('ok');
    }).catch(function () { S.dirty = true; setSave('x'); });
  }

  /* ---------- timer ---------- */
  function tick() {
    if (!S.aktif) return;
    var t = $('#x-timer');
    var sisa = Math.max(0, Math.ceil((S.endAt - Date.now()) / 1000));
    t.textContent = hms(sisa);
    t.className = 'timer' + (sisa <= 120 ? ' crit' : sisa <= 600 ? ' low' : '');
    if (sisa <= 0 && !S.submitting) kumpulkan(true);
  }

  /* ---------- panel daftar & kumpul ---------- */
  function panelDaftar() {
    var c = hitung();
    var g = S.soal.map(function (q, pos) { return '<button data-p="' + pos + '" class="' + kelasGrid(q, pos) + '">' + (pos + 1) + '</button>'; }).join('');
    var L = layer('<h3>Daftar Soal</h3><div class="legend"><span class="a"><i></i>Terjawab</span><span class="p"><i></i>Sebagian</span><span class="r"><i></i>Ditandai</span><span><i></i>Belum</span></div><div class="grid">' + g + '</div>'
      + '<p class="sub" style="margin:0 0 12px;color:var(--muted);font-size:14px">Terjawab ' + c.done + ' · Sebagian ' + c.part + ' · Ditandai ' + c.ragu + ' · Belum ' + c.none + '</p>'
      + '<button class="btn" id="p-kumpul">Kumpulkan Jawaban</button><div style="height:8px"></div><button class="btn line" id="p-tutup">Kembali ke soal</button>');
    $$('.grid button', L).forEach(function (b) { b.onclick = function () { S.idx = +b.dataset.p; tutupLayer(); renderSoal(); }; });
    $('#p-tutup').onclick = tutupLayer;
    $('#p-kumpul').onclick = konfirmasiKumpul;
  }
  function konfirmasiKumpul() {
    var c = hitung(), adaMasalah = c.none + c.part + c.ragu > 0;
    var info = adaMasalah ? '<div class="msg" style="background:var(--warn-l);color:var(--warn)">' + (c.none ? c.none + ' soal belum dijawab. ' : '') + (c.part ? c.part + ' soal baru terjawab sebagian. ' : '') + (c.ragu ? c.ragu + ' soal masih ditandai.' : '') + '</div>' : '<div class="msg ok">Semua soal sudah terjawab.</div>';
    layer('<h3>Kumpulkan jawaban?</h3>' + info + '<p style="font-size:14.5px;color:var(--muted)">Setelah dikumpulkan, jawaban <b>tidak bisa diubah</b> dan latihan tidak bisa diulang.</p><button class="btn" id="p-ya">Ya, kumpulkan</button><div style="height:8px"></div><button class="btn line" id="p-no">Periksa lagi</button>', { center: true });
    $('#p-no').onclick = tutupLayer;
    $('#p-ya').onclick = function () { kumpulkan(false); };
  }
  function zoom(src) {
    var z = document.createElement('div'); z.className = 'zoom'; z.innerHTML = '<button class="x">Tutup ✕</button><img alt="Gambar diperbesar" src="' + src + '">';
    document.body.appendChild(z); $('.x', z).onclick = function () { z.remove(); };
  }

  function berhentiUjian() {
    S.aktif = false; clearInterval(timerId); clearInterval(saveId);
    $('#exam').hidden = true; $$('main').forEach(function (m) { m.hidden = true; });
  }

  /* ---------- kumpulkan (submit) ---------- */
  function kumpulkan(otomatis) {
    if (S.submitting) return; S.submitting = true;
    layer('<div class="center"><h3>' + (otomatis ? 'Waktu habis' : 'Mengirim jawaban') + '</h3><p class="sub" style="color:var(--muted)">Mohon tunggu, jangan tutup halaman ini…</p><div class="spin" style="margin:6px auto;border-color:var(--line);border-top-color:var(--orange)"></div></div>', { center: true, sticky: true });
    kirimCoba(0);
  }
  function kirimCoba(n) {
    var durasi = Math.max(0, Math.round((Date.now() - S.mulaiMs) / 60000 * 10) / 10);
    api('submit', { nisn: S.nisn, pk: S.pk, jawaban: S.jawaban, durasi_menit: durasi }, 30000).then(function (r) {
      if (r.ok) return selesai(r);
      gagalKirim(r.error || r.pesan || 'Server menolak pengiriman.');
    }).catch(function (e) { if (n < 2) setTimeout(function () { kirimCoba(n + 1); }, 2500 * (n + 1)); else gagalKirim(e.message); });
  }
  function gagalKirim(err) {
    layer('<h3>Jawaban belum terkirim</h3><div class="msg err">' + esc(err) + '</div><p style="font-size:14.5px;color:var(--muted)">Jawabanmu aman tersimpan di HP ini. Pastikan sinyal baik lalu ketuk <b>Coba kirim lagi</b>. Jangan tutup halaman.</p><button class="btn" id="p-ulang">Coba kirim lagi</button>', { center: true, sticky: true });
    $('#p-ulang').onclick = function () { layer('<div class="center"><p>Mengirim…</p></div>', { center: true, sticky: true }); kirimCoba(0); };
  }
  function selesai(r) {
    tutupLayer(); berhentiUjian();
    store(kunciLokal(), null);
    $('#dn-nama').textContent = S.nama; $('#dn-kelas').textContent = 'Kelas ' + S.kelas;
    var nb = $('#dn-nilai-box');
    if (r.nilai != null) { nb.hidden = false; $('#dn-nilai').textContent = numId(r.nilai); } else nb.hidden = true;
    var c = hitung();
    var kv = [['Paket', S.paket.nama], ['Soal dijawab', (c.done + c.part) + ' dari ' + S.soal.length]];
    if (r.skor != null && r.total_bobot != null) kv.push(['Skor', numId(r.skor) + ' dari ' + numId(r.total_bobot)]);
    kv.push(['Dikirim', jamStr(Date.now())]);
    $('#dn-kv').innerHTML = kv.map(function (x) { return '<b>' + esc(x[0]) + '</b><span>' + esc(x[1]) + '</span>'; }).join('');
    $('#b-dn-paket').onclick = function () { segarkanPaket(); };
    $('#b-dn').onclick = function () { segarkanPaket(); };
    show('s-done');
  }

  /* ---------- awal ---------- */
  initLogin();
  api('info', {}, 15000).then(function (i) { if (i && i.ok) applyInfo(i); else applyInfo({}); })
    .catch(function (e) { applyInfo({}); if (C.API_URL && C.API_URL !== 'GANTI_DENGAN_URL_EXEC_BARU') msg($('#m-login'), e.message, 'err'); });
})();
