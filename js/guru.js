/* LATIHAN TKA KELAS 6 MI HUSNAYAIN — halaman guru */
(function () {
  'use strict';
  var C = window.UJIAN_CONFIG || {};
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\{(\d+)\/(\d+)\}/g, '<span class="frac"><span class="n">$1</span><span class="d">$2</span></span>').replace(/\n/g, '<br>'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function num(x) { return String(Math.round(Number(x) * 10) / 10).replace('.', ','); }
  function num2(x) { return String(Math.round(Number(x) * 100) / 100).replace('.', ','); }
  function parseJson(v) {
    if (v == null) return {};
    if (typeof v === 'object') return v;
    try { var o = JSON.parse(String(v)); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
  }
  function srcGambar(g) {
    g = String(g || '').trim();
    if (!g) return '';
    var dir = C.GAMBAR_DIR || 'gambar/';
    if (g.indexOf('http://') === 0 || g.indexOf('https://') === 0) return g;
    if (g.indexOf(dir) === 0) return g;
    if (dir !== 'gambar/' && g.indexOf('gambar/') === 0) return g;
    return dir + g;
  }

  var KKM = 70, NISN_UJI = '1234567890';
  var D = null, PIN = '', PK = '', tab = 'dashboard', filterKelas = '';
  var linkCache = {}, waSiap = {};

  function api(action, data) {
    if (!C.API_URL || C.API_URL === 'GANTI_DENGAN_URL_EXEC_BARU') return Promise.reject(new Error('Alamat server belum diatur (js/config.js).'));
    var b = { action: action, pin: PIN }; for (var k in (data || {})) b[k] = data[k];
    return fetch(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(b), redirect: 'follow' })
      .then(function (r) { return r.json(); }).catch(function () { throw new Error('Tidak bisa terhubung ke server.'); });
  }
  function toast(m) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3000); }
  function simpanCSV(rows, nama) {
    var csv = '\ufeff' + rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = nama; document.body.appendChild(a); a.click(); a.remove();
  }
  function tglStr() { var d = new Date(); return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()); }
  function jamStr(ms) { var d = new Date(Number(ms)); if (isNaN(d.getTime())) return ''; return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function kodePaket(p) { return (p && (p.kode || p.pk)) || ''; }
  function paketAktif() { return (D.paket_list || []).filter(function (p) { return kodePaket(p) === PK; })[0] || {}; }
  function isUji(nisn) { return String(nisn || '') === NISN_UJI; }
  function siswaNyata() { return (D.siswa || []).filter(function (x) { return !isUji(x.nisn); }); }
  function hasilNyata() { return (D.hasil || []).filter(function (x) { return !isUji(x.nisn); }); }
  function siswaByNisn(nisn) { return (D.siswa || []).filter(function (x) { return String(x.nisn) === String(nisn); })[0]; }
  function hasilByNisn(nisn) { return (D.hasil || []).filter(function (x) { return String(x.nisn) === String(nisn); })[0]; }
  function jawabanOf(rec) { return parseJson(rec && (rec.jawaban_json != null ? rec.jawaban_json : rec.jawaban)); }
  function skorOf(rec) { return parseJson(rec && (rec.skor_json != null ? rec.skor_json : rec.skor)); }
  function kosongAns(a) { return String(a == null ? '' : a).replace(/[-_,;\s]/g, '') === ''; }
  function statusButir(q, rec) {
    var ans = jawabanOf(rec)[q.no], s = Number(skorOf(rec)[q.no]) || 0;
    if (kosongAns(ans)) return { label: 'Kosong', fraksi: 0 };
    if (s >= 0.999) return { label: 'Benar', fraksi: s };
    if (s > 0) return { label: 'Sebagian', fraksi: s };
    return { label: 'Salah', fraksi: 0 };
  }
  function teksJawaban(q, ans) {
    if (kosongAns(ans)) return '(kosong)';
    if (q.tipe === 'pg') return String(ans).trim().toUpperCase();
    if (q.tipe === 'pgk') return String(ans).split(/[,;\s]+/).filter(Boolean).sort(function (a, b) { return a - b; }).join(', ');
    var p = String(ans || '').toUpperCase().split('-');
    return (q.opsi || []).map(function (_, i) { return (i + 1) + ':' + (p[i] === 'B' ? 'B' : p[i] === 'S' ? 'S' : '-'); }).join('  ');
  }
  function teksKunci(q) {
    if (q.tipe === 'pg') return String(q.kunci || '').trim().toUpperCase();
    if (q.tipe === 'pgk') return String(q.kunci || '').split(/[,;\s]+/).filter(Boolean).sort(function (a, b) { return a - b; }).join(', ');
    var p = String(q.kunci || '').toUpperCase().split('-');
    return (q.opsi || []).map(function (_, i) { return (i + 1) + ':' + (p[i] === 'B' ? 'B' : p[i] === 'S' ? 'S' : '-'); }).join('  ');
  }
  function kelasOpt() {
    var ks = []; (D.siswa || []).forEach(function (x) { if (ks.indexOf(x.kelas) < 0) ks.push(x.kelas); }); ks.sort();
    return '<option value="">Semua kelas</option>' + ks.map(function (k) { return '<option' + (k === filterKelas ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
  }
  function waNorm(v) {
    var s = String(v == null ? '' : v).split(/[\/,;]/)[0].replace(/\D/g, '');
    if (!s) return '';
    if (s.indexOf('62') !== 0) { if (s.charAt(0) === '0') s = '62' + s.slice(1); else if (s.charAt(0) === '8') s = '62' + s; }
    return /^62\d{8,13}$/.test(s) ? s : '';
  }

  /* ---------- masuk ---------- */
  $('#g-form').onsubmit = function (e) {
    e.preventDefault(); PIN = $('#pin').value.trim();
    var m = $('#g-msg'); m.hidden = true;
    var btn = $('#g-btn'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Memeriksa…';
    muat().then(function () {
      btn.disabled = false; btn.textContent = 'Masuk';
      try { sessionStorage.setItem('g_pin_tka', PIN); } catch (x) {}
    }).catch(function (er) { btn.disabled = false; btn.textContent = 'Masuk'; m.hidden = false; m.textContent = er.message; });
  };
  $('#g-out').onclick = function () { try { sessionStorage.removeItem('g_pin_tka'); } catch (x) {} location.reload(); };
  $('#g-ref').onclick = function () { linkCache = {}; waSiap = {}; muat().then(function () { toast('Data diperbarui'); }).catch(function (e) { toast(e.message); }); };
  $$('#g-nav button').forEach(function (b) { b.onclick = function () { gantiTab(b.dataset.t); }; });
  $$('#g-nav-bawah button[data-t]').forEach(function (b) {
    if (b.dataset.t === 'lainnya') { b.onclick = function () { bukaSheet(); }; return; }
    b.onclick = function () { gantiTab(b.dataset.t); };
  });
  $$('#sheet-lainnya [data-t]').forEach(function (b) { b.onclick = function () { tutupSheet(); gantiTab(b.dataset.t); }; });
  $('#sheet-x').onclick = function () { tutupSheet(); };
  $('#sheet-bg').onclick = function (e) { if (e.target === this) tutupSheet(); };
  $('#sheet-keluar').onclick = function () { tutupSheet(); $('#g-out').click(); };
  $('#g-pk').onchange = function () { PK = this.value; muat().catch(function (e) { toast(e.message); }); };

  function muat() {
    return api('guru', { pk: PK }).then(function (r) {
      if (!r.ok) throw new Error(r.error || r.pesan || 'PIN salah atau gagal memuat data.');
      D = r;
      var list = r.paket_list || [];
      if (r.pk && list.some(function (p) { return kodePaket(p) === r.pk; })) PK = r.pk;
      else if (!PK || !list.some(function (p) { return kodePaket(p) === PK; })) PK = list.length ? kodePaket(list[0]) : '';
      var judul = (r.pengaturan && r.pengaturan.judul) || 'LATIHAN TKA KELAS 6 MI HUSNAYAIN';
      $('#g-login').hidden = true; $('#g-app').hidden = false;
      $('#g-judul').textContent = judul;
      $('#g-brand-judul').textContent = judul;
      $$('[data-judul]').forEach(function (e) { e.textContent = judul; });
      document.title = 'Guru — ' + judul;
      var pa = paketAktif();
      $('#g-sub').textContent = list.length ? [PK, pa.mapel, pa.nama].filter(Boolean).join(' · ') : 'Belum ada paket';
      var sp = $('#g-pk');
      sp.innerHTML = list.map(function (p) { var k = kodePaket(p); return '<option value="' + esc(k) + '"' + (k === PK ? ' selected' : '') + '>' + esc(k + (p.nama ? ' — ' + p.nama : '')) + '</option>'; }).join('');
      render();
    });
  }
  var monTimer = null, tickTimer = null;
  function stopMonTimer() { if (monTimer) { clearInterval(monTimer); monTimer = null; } if (tickTimer) { clearInterval(tickTimer); tickTimer = null; } }
  function tickSisa() {
    var now = Date.now();
    $$('[data-sisa]').forEach(function (el) {
      var dl = Number(el.getAttribute('data-sisa')) || 0;
      el.textContent = sisaStr(dl - now);
      if (dl - now <= 0) el.className = 'tag b';
    });
  }
  function tutupSheet() { var s = $('#sheet-bg'); if (s) s.classList.remove('buka'); }
  function bukaSheet() { var s = $('#sheet-bg'); if (s) s.classList.add('buka'); }
  function gantiTab(t) {
    tab = t;
    stopMonTimer();
    tutupSheet();
    $$('#g-nav button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
    $$('#g-nav-bawah button[data-t]').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
    ['dashboard', 'paket', 'monitoring', 'hasil', 'analisis', 'peringkat', 'siswa', 'ortu', 'pengaturan'].forEach(function (x) { $('#t-' + x).hidden = x !== t; });
    render();
    if (t === 'monitoring') {
      tickSisa();
      tickTimer = setInterval(tickSisa, 1000);
      monTimer = setInterval(function () { if (document.visibilityState !== 'hidden') muat().catch(function () {}); }, 30000);
    }
  }
  function render() {
    if (!D) return;
    ({ dashboard: rDashboard, paket: rPaket, monitoring: rMonitoring, hasil: rHasil, analisis: rAnalisis, peringkat: rPeringkat, siswa: rSiswa, ortu: rOrtu, pengaturan: rPengaturan })[tab]();
  }

  /* ---------- Dashboard ---------- */
  function rDashboard() {
    var nyata = siswaNyata(), hasil = hasilNyata();
    var nilai = hasil.map(function (h) { return Number(h.nilai); }).filter(function (v) { return isFinite(v); });
    var rata = nilai.length ? nilai.reduce(function (a, b) { return a + b; }, 0) / nilai.length : null;
    var totalSiswa = nyata.length || 38;
    var h = '<div class="cards">'
      + '<div class="stat"><b>' + hasil.length + '</b><span>Total pengerjaan (paket ' + esc(PK || '-') + ')</span></div>'
      + '<div class="stat"><b>' + (rata == null ? '-' : num(rata)) + '</b><span>Rata-rata nilai</span></div>'
      + '<div class="stat"><b>' + hasil.length + '/' + totalSiswa + '</b><span>Siswa selesai</span></div>'
      + '<div class="stat"><b>' + (nilai.length ? num(Math.max.apply(null, nilai)) : '-') + '</b><span>Nilai tertinggi</span></div>'
      + '<div class="stat"><b>' + (nilai.length ? num(Math.min.apply(null, nilai)) : '-') + '</b><span>Nilai terendah</span></div>'
      + '</div>';
    var bucket = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    nilai.forEach(function (v) { var i = Math.min(9, Math.max(0, Math.floor(v / 10))); bucket[i]++; });
    var maks = Math.max.apply(null, bucket.concat([1]));
    h += '<div class="card"><h2>Sebaran Nilai — ' + esc(PK || '-') + '</h2>'
      + '<div class="chart">' + bucket.map(function (n, i) {
        var lab = i === 9 ? '90-100' : (i * 10) + '-' + (i * 10 + 9);
        return '<div class="col"><span class="cnt">' + n + '</span><div class="bar-v' + (i >= 7 ? ' teal' : '') + '" style="height:' + Math.round(n / maks * 120) + 'px"></div><span class="lab">' + lab + '</span></div>';
      }).join('') + '</div>'
      + '<p class="small" style="margin:8px 0 0">Bucket 0-9, 10-19, …, 90-100. Warna teal = nilai 70 ke atas (KKM ' + KKM + '). Siswa uji (MURID COBA) tidak dihitung.</p></div>';
    $('#t-dashboard').innerHTML = h;
  }

  /* ---------- Paket & Token ---------- */
  function rPaket() {
    var L = D.paket_list || [], h = '';
    if (!L.length) h += '<div class="msg info">Belum ada paket. Paket dibuat di Google Sheet DB.</div>';
    else {
      h += '<div class="tw"><table class="t"><tr><th>Kode</th><th>Nama Paket</th><th>Mapel</th><th>Token</th><th class="n">Durasi</th><th>Status</th><th>Tampil</th><th class="noprint">Ubah</th></tr>';
      L.forEach(function (p) {
        var k = kodePaket(p);
        var status = p.status || p.keadaan || '-';
        var tampil = p.tampil === 'tidak' ? 'Tidak' : 'Ya';
        var tombolTampil = p.tampil === 'tidak'
          ? '<button class="btn sm" data-tampil="' + esc(k) + '" data-nilai="ya">Tampilkan</button>'
          : '<button class="btn sm" data-tampil="' + esc(k) + '" data-nilai="tidak">Sembunyikan</button>';
        h += '<tr' + (k === PK ? ' style="background:#FFF7F0"' : '') + '><td><b>' + esc(k) + '</b></td><td>' + esc(p.nama || '') + '</td><td>' + esc(p.mapel || '') + '</td>'
          + '<td><code>' + esc(p.token || '-') + '</code></td><td class="n">' + esc(p.durasi_menit != null ? p.durasi_menit + ' mnt' : '-') + '</td><td>' + esc(status) + '</td><td>' + tampil + '</td>'
          + '<td class="noprint"><button class="btn sm" data-ubah="' + esc(k) + '">Ubah</button> ' + tombolTampil + '</td></tr>';
      });
      h += '</table></div><p class="small">Token ditampilkan agar mudah dibagikan ke siswa. Ubah token, durasi, atau status lewat tombol Ubah (tersimpan ke server). Paket yang disembunyikan tidak muncul di daftar siswa; MURID COBA tetap melihat semua paket.</p><div id="p-form"></div>';
    }
    var el = $('#t-paket'); el.innerHTML = h;
    $$('[data-ubah]', el).forEach(function (b) {
      b.onclick = function () { formPaket(L.filter(function (p) { return kodePaket(p) === b.dataset.ubah; })[0]); };
    });
    $$('[data-tampil]', el).forEach(function (b) {
      b.onclick = function () {
        b.disabled = true;
        api('guru_paket_set', { pk: b.dataset.tampil, field: 'tampil', value: b.dataset.nilai }).then(function (r) {
          if (!r.ok) throw new Error(r.error || 'Gagal mengubah tampil.');
          return muat();
        }).then(function () { toast('Paket ' + b.dataset.tampil + ' diperbarui'); })
          .catch(function (e) { b.disabled = false; toast(e.message); });
      };
    });
  }
  function formPaket(p) {
    if (!p) return;
    var k = kodePaket(p);
    var h = '<div class="card"><h2>Ubah Paket ' + esc(k) + '</h2><div class="fg">'
      + '<label>Token<input id="pf-token" value="' + esc(p.token || '') + '" autocomplete="off"></label>'
      + '<label>Durasi (menit)<input id="pf-dur" type="number" min="5" value="' + esc(p.durasi_menit != null ? p.durasi_menit : 90) + '"></label>'
      + '<label>Status<select id="pf-status">'
      + ['aktif', 'buka', 'tutup', 'draf', 'arsip'].map(function (s) { return '<option value="' + s + '"' + (String(p.status || p.keadaan || '') === s ? ' selected' : '') + '>' + s + '</option>'; }).join('')
      + '</select></label>'
      + '<label>Tampil di daftar siswa<select id="pf-tampil">'
      + ['ya', 'tidak'].map(function (s) { return '<option value="' + s + '"' + (String(p.tampil || 'ya') === s ? ' selected' : '') + '>' + (s === 'ya' ? 'Ya — tampil' : 'Tidak — sembunyikan') + '</option>'; }).join('')
      + '</select></label></div>'
      + '<div style="height:10px"></div><button class="btn sm" id="pf-simpan">Simpan Perubahan</button> <button class="btn sm line" id="pf-batal">Batal</button>'
      + '<p class="small">Hanya kolom yang berubah yang dikirim ke server (satu per satu).</p></div>';
    var f = $('#p-form'); f.innerHTML = h; f.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    $('#pf-batal').onclick = function () { f.innerHTML = ''; };
    $('#pf-simpan').onclick = function () {
      var btn = this; btn.disabled = true; btn.textContent = 'Menyimpan…';
      var tugas = [];
      var tokenBaru = $('#pf-token').value.trim(), durBaru = $('#pf-dur').value, statusBaru = $('#pf-status').value, tampilBaru = $('#pf-tampil').value;
      if (tokenBaru !== String(p.token || '')) tugas.push({ field: 'token', value: tokenBaru });
      if (String(durBaru) !== String(p.durasi_menit != null ? p.durasi_menit : '')) tugas.push({ field: 'durasi_menit', value: Number(durBaru) || durBaru });
      if (statusBaru !== String(p.status || p.keadaan || '')) tugas.push({ field: 'status', value: statusBaru });
      if (tampilBaru !== String(p.tampil || 'ya')) tugas.push({ field: 'tampil', value: tampilBaru });
      if (!tugas.length) { btn.disabled = false; btn.textContent = 'Simpan Perubahan'; toast('Tidak ada perubahan.'); return; }
      tugas.reduce(function (pr, t) {
        return pr.then(function () {
          return api('guru_paket_set', { pk: k, field: t.field, value: t.value }).then(function (r) { if (!r.ok) throw new Error(r.error || 'Gagal menyimpan ' + t.field); });
        });
      }, Promise.resolve()).then(function () { return muat(); }).then(function () { toast('Paket ' + k + ' diperbarui'); })
        .catch(function (e) { btn.disabled = false; btn.textContent = 'Simpan Perubahan'; toast(e.message); });
    };
  }

  /* ---------- Monitoring ---------- */
  function statusByNisn(nisn) {
    var L = D.status || [];
    for (var i = 0; i < L.length; i++) { if (String(L[i].nisn) === String(nisn)) return L[i]; }
    return null;
  }
  function hitungTerjawab(jawaban) {
    var n = 0;
    for (var k in (jawaban || {})) { if (!kosongAns(jawaban[k])) n++; }
    return n;
  }
  function sisaStr(ms) {
    if (ms == null || isNaN(ms)) return '—';
    if (ms <= 0) return 'Waktu habis';
    var s = Math.floor(ms / 1000);
    return pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  }
  function keadaanSiswa(x) {
    var h = hasilByNisn(x.nisn);
    if (h && (h.selesai || h.nilai != null)) return { k: 'selesai', nilai: h.nilai, st: statusByNisn(x.nisn) };
    var s = statusByNisn(x.nisn);
    if (s && String(s.status || '').toLowerCase() === 'selesai') return { k: 'selesai', nilai: null, st: s };
    if (s && (String(s.status || '').toLowerCase() === 'mengerjakan' || String(s.status || '').toLowerCase() === 'berlangsung')) return { k: 'mengerjakan', nilai: null, st: s };
    return { k: 'belum', nilai: null, st: s };
  }
  function rMonitoring() {
    var nyata = siswaNyata();
    var P = paketAktif();
    var durasiMs = (Number(P.durasi_menit) || 0) * 60000;
    var totalSoal = (D.soal || []).length;
    var cS = 0, cM = 0, cB = 0;
    nyata.forEach(function (x) { var k = keadaanSiswa(x).k; if (k === 'selesai') cS++; else if (k === 'mengerjakan') cM++; else cB++; });
    var h = '<div class="cards"><div class="stat"><b>' + nyata.length + '</b><span>Siswa</span></div><div class="stat"><b>' + cS + '</b><span>Selesai</span></div><div class="stat"><b>' + cM + '</b><span>Mengerjakan</span></div><div class="stat"><b>' + cB + '</b><span>Belum</span></div></div>';
    h += '<div class="row"><select id="f-kelas">' + kelasOpt() + '</select><span class="small">Paket <b>' + esc(PK || '-') + '</b> · siswa uji tidak dihitung. Diperbarui otomatis tiap 30 detik selama tab ini dibuka.</span></div>';
    var urut = { mengerjakan: 0, selesai: 1, belum: 2 };
    var rows = nyata.filter(function (x) { return !filterKelas || x.kelas === filterKelas; }).sort(function (a, b) {
      var ka = keadaanSiswa(a).k, kb = keadaanSiswa(b).k;
      return (urut[ka] - urut[kb]) || String(a.kelas + a.nama).localeCompare(String(b.kelas + b.nama));
    });
    h += '<div class="tw"><table class="t"><tr><th>No</th><th>Nama</th><th>Kelas</th><th>Keadaan</th><th>Dijawab</th><th>Sisa waktu</th><th>Terakhir simpan</th><th class="n">Nilai</th></tr>';
    rows.forEach(function (x, i) {
      var st = keadaanSiswa(x);
      var tg = st.k === 'selesai' ? '<span class="tag ok">Selesai</span>' : st.k === 'mengerjakan' ? '<span class="tag w">Mengerjakan</span>' : '<span class="tag">Belum</span>';
      var dijawab = '—', sisa = '—', simpan = '—';
      if (st.k === 'mengerjakan' && st.st) {
        var tj = Number(st.st.terjawab) || 0, tot = Number(st.st.total) || totalSoal || 0;
        var pct = tot ? Math.round(tj / tot * 100) : 0;
        dijawab = '<div class="pbar"><i style="width:' + pct + '%"></i></div>' + tj + ' / ' + tot;
        if (durasiMs && Number(st.st.mulai_ms)) {
          var dl = Number(st.st.mulai_ms) + durasiMs;
          sisa = '<span data-sisa="' + dl + '">' + sisaStr(dl - Date.now()) + '</span>';
        }
        simpan = Number(st.st.simpan_ms) ? jamStr(Number(st.st.simpan_ms)) : '—';
      } else if (st.k === 'selesai') {
        var rec = hasilByNisn(x.nisn);
        if (rec) dijawab = hitungTerjawab(jawabanOf(rec)) + ' / ' + (totalSoal || 0);
      }
      h += '<tr><td>' + (i + 1) + '</td><td>' + esc(x.nama) + '</td><td>' + esc(x.kelas) + '</td><td>' + tg + '</td><td style="min-width:150px">' + dijawab + '</td><td class="n">' + sisa + '</td><td class="n">' + simpan + '</td><td class="n">' + (st.nilai != null ? '<b>' + num(st.nilai) + '</b>' : '') + '</td></tr>';
    });
    $('#t-monitoring').innerHTML = h + '</table></div>';
    $('#f-kelas').onchange = function () { filterKelas = this.value; rMonitoring(); };
  }

  /* ---------- Hasil ---------- */
  function rHasil() {
    var rows = (D.hasil || []).slice().sort(function (a, b) { return (Number(b.nilai) || 0) - (Number(a.nilai) || 0); });
    var h = '<div class="row"><button class="btn sm" id="b-csv">Unduh CSV</button><span class="small">Paket <b>' + esc(PK || '-') + '</b> · ketuk satu baris untuk melihat detail per soal.</span></div>';
    if (!rows.length) h += '<div class="msg info">Belum ada hasil masuk untuk paket ini.</div>';
    else {
      h += '<div class="tw"><table class="t"><tr><th>No</th><th>Nama</th><th>Kelas</th><th class="n">Nilai</th><th class="n">Skor</th><th class="n">Durasi</th><th>Selesai</th><th>Ket.</th></tr>';
      rows.forEach(function (r, i) {
        var ket = r.nilai == null ? '' : (Number(r.nilai) >= KKM ? '<span class="tag ok">Tuntas</span>' : '<span class="tag b">Belum tuntas</span>');
        var uji = isUji(r.nisn) ? ' <span class="tag uji">uji</span>' : '';
        h += '<tr class="click" data-nisn="' + esc(r.nisn) + '"><td>' + (i + 1) + '</td><td>' + esc(r.nama) + uji + '</td><td>' + esc(r.kelas) + '</td>'
          + '<td class="n"><b>' + (r.nilai == null ? '' : num(r.nilai)) + '</b></td><td class="n">' + (r.skor == null ? '' : num2(r.skor) + (r.total_bobot != null ? ' / ' + num2(r.total_bobot) : '')) + '</td>'
          + '<td class="n">' + (r.durasi_menit == null ? '' : num(r.durasi_menit) + ' mnt') + '</td><td>' + esc(r.selesai || '') + '</td><td>' + ket + '</td></tr>';
      });
      h += '</table></div>';
    }
    var el = $('#t-hasil'); el.innerHTML = h;
    var bc = $('#b-csv');
    if (bc) bc.onclick = function () {
      var out = [['No', 'Nama', 'Kelas', 'NISN', 'Nilai', 'Skor', 'Total Bobot', 'Durasi (menit)', 'Selesai', 'Keterangan']];
      rows.forEach(function (r, i) { out.push([i + 1, r.nama, r.kelas, r.nisn, r.nilai == null ? '' : r.nilai, r.skor == null ? '' : r.skor, r.total_bobot == null ? '' : r.total_bobot, r.durasi_menit == null ? '' : r.durasi_menit, r.selesai || '', r.nilai == null ? '' : (Number(r.nilai) >= KKM ? 'Tuntas' : 'Belum tuntas')]); });
      simpanCSV(out, 'hasil-' + String(PK || 'paket').toLowerCase() + '-' + tglStr() + '.csv');
    };
    $$('tr.click', el).forEach(function (tr) { tr.onclick = function () { detailHasil(tr); }; });
  }
  function detailHasil(tr) {
    var nx = tr.nextSibling; if (nx && nx.className === 'dt') { nx.remove(); return; }
    var rec = hasilByNisn(tr.dataset.nisn); if (!rec) return;
    var soal = D.soal || [];
    var rows = soal.map(function (q) {
      var st = statusButir(q, rec), b = Number(q.bobot) || 1;
      var tag = st.label === 'Benar' ? '<span class="tag ok">Benar</span>' : st.label === 'Sebagian' ? '<span class="tag w">Sebagian</span>' : st.label === 'Kosong' ? '<span class="tag">Kosong</span>' : '<span class="tag b">Salah</span>';
      var soalRingkas = String(q.soal || '').replace(/\s+/g, ' ');
      if (soalRingkas.length > 90) soalRingkas = soalRingkas.slice(0, 90) + '…';
      return '<tr><td>' + q.no + '</td><td>' + fmt(soalRingkas) + '</td><td>' + esc(teksJawaban(q, jawabanOf(rec)[q.no])) + '</td><td><b>' + esc(teksKunci(q)) + '</b></td><td>' + tag + '</td><td class="n">' + num2(st.fraksi * b) + ' / ' + num2(b) + '</td><td>' + esc(q.materi || '') + '</td></tr>';
    }).join('');
    var r = document.createElement('tr'); r.className = 'dt';
    r.innerHTML = '<td colspan="8"><b>Detail — ' + esc(rec.nama) + ' (Kelas ' + esc(rec.kelas) + ')</b>'
      + '<div class="tw" style="margin-top:8px"><table class="t"><tr><th>No</th><th>Soal (ringkas)</th><th>Jawaban siswa</th><th>Kunci</th><th>Benar/Salah</th><th class="n">Skor</th><th>Materi</th></tr>' + rows + '</table></div></td>';
    tr.parentNode.insertBefore(r, tr.nextSibling);
  }

  /* ---------- Analisis Soal ---------- */
  function rAnalisis() {
    var A = D.analisis || [], soal = D.soal || [];
    var byNo = {}; A.forEach(function (a) { byNo[a.no] = a; });
    var h = '<div class="row"><span class="small">Paket <b>' + esc(PK || '-') + '</b> · kategori: <b>Mudah</b> ≥70%, <b>Sedang</b> 40–69%, <b>Sulit</b> &lt;40%.</span></div>';
    if (!soal.length) { $('#t-analisis').innerHTML = h + '<div class="msg info">Belum ada soal untuk paket ini.</div>'; return; }
    h += '<div class="tw"><table class="t"><tr><th>No</th><th>Materi</th><th class="n">Peserta (n)</th><th>% Benar</th><th>Kategori</th></tr>';
    soal.forEach(function (q) {
      var a = byNo[q.no];
      var pct = a == null || a.pct_benar == null ? null : (Number(a.pct_benar) <= 1 ? Number(a.pct_benar) * 100 : Number(a.pct_benar));
      var kat = pct == null ? '' : (pct >= 70 ? '<span class="tag ok">Mudah</span>' : pct >= 40 ? '<span class="tag w">Sedang</span>' : '<span class="tag b">Sulit</span>');
      h += '<tr><td><b>' + q.no + '</b></td><td>' + esc(q.materi || '') + '</td><td class="n">' + (a && a.n != null ? a.n : '-') + '</td>'
        + '<td style="min-width:170px">' + (pct == null ? '-' : '<div class="pbar"><i style="width:' + Math.round(pct) + '%"></i></div>' + num(pct) + '%') + '</td><td>' + kat + '</td></tr>';
    });
    $('#t-analisis').innerHTML = h + '</table></div>';
  }

  /* ---------- Peringkat ---------- */
  function rPeringkat() {
    var rows = hasilNyata().slice().sort(function (a, b) { return (Number(b.nilai) || 0) - (Number(a.nilai) || 0) || String(a.nama).localeCompare(String(b.nama)); });
    var h = '<div class="row"><span class="small">Paket <b>' + esc(PK || '-') + '</b> · siswa uji (MURID COBA) tidak masuk peringkat.</span></div>';
    if (!rows.length) { $('#t-peringkat').innerHTML = h + '<div class="msg info">Belum ada hasil untuk diperingkat.</div>'; return; }
    var top = rows.slice(0, 3);
    h += '<div class="podium">' + top.map(function (r, i) {
      return '<div class="pod r' + (i + 1) + '"><div class="rank">' + (i + 1) + '</div><b>' + esc(r.nama) + '</b><div class="nil">' + (r.nilai == null ? '-' : num(r.nilai)) + '</div><span>Kelas ' + esc(r.kelas) + (r.skor != null && r.total_bobot != null ? ' · skor ' + num2(r.skor) + '/' + num2(r.total_bobot) : '') + '</span></div>';
    }).join('') + '</div>';
    h += '<div class="tw"><table class="t"><tr><th>Peringkat</th><th>Nama</th><th>Kelas</th><th class="n">Nilai</th><th class="n">Skor</th><th class="n">Durasi</th><th>Ket.</th></tr>';
    rows.forEach(function (r, i) {
      var ket = r.nilai == null ? '' : (Number(r.nilai) >= KKM ? '<span class="tag ok">Tuntas</span>' : '<span class="tag b">Belum tuntas</span>');
      h += '<tr><td><b>' + (i + 1) + '</b></td><td>' + esc(r.nama) + '</td><td>' + esc(r.kelas) + '</td><td class="n"><b>' + (r.nilai == null ? '' : num(r.nilai)) + '</b></td><td class="n">' + (r.skor == null ? '' : num2(r.skor) + (r.total_bobot != null ? ' / ' + num2(r.total_bobot) : '')) + '</td><td class="n">' + (r.durasi_menit == null ? '' : num(r.durasi_menit) + ' mnt') + '</td><td>' + ket + '</td></tr>';
    });
    $('#t-peringkat').innerHTML = h + '</table></div>';
  }

  /* ---------- Siswa ---------- */
  function rSiswa() {
    var rows = (D.siswa || []).slice().sort(function (a, b) { return (Number(a.no) || 0) - (Number(b.no) || 0) || String(a.kelas + a.nama).localeCompare(String(b.kelas + b.nama)); });
    var h = '<div class="row"><select id="f-kelas">' + kelasOpt() + '</select><span class="small">Total ' + rows.length + ' siswa.</span></div>';
    h += '<div class="tw"><table class="t"><tr><th>No</th><th>Nama</th><th>Kelas</th><th>NISN</th><th>Keterangan</th></tr>';
    rows.filter(function (x) { return !filterKelas || x.kelas === filterKelas; }).forEach(function (x, i) {
      h += '<tr><td>' + (x.no != null ? x.no : i + 1) + '</td><td>' + esc(x.nama) + '</td><td>' + esc(x.kelas) + '</td><td>' + esc(x.nisn) + '</td><td>' + (isUji(x.nisn) ? '<span class="tag uji">uji</span> <span class="small">MURID COBA — tidak dihitung di peringkat/KPI/kirim ortu</span>' : '') + '</td></tr>';
    });
    $('#t-siswa').innerHTML = h + '</table></div>';
    $('#f-kelas').onchange = function () { filterKelas = this.value; rSiswa(); };
  }

  /* ---------- Kirim ke Ortu (PDF + WhatsApp) ---------- */
  function pesanWA(siswa, rec, links) {
    var P = paketAktif();
    var nilai = rec && rec.nilai != null ? Number(rec.nilai) : null;
    var judul = (D.pengaturan && D.pengaturan.judul) || 'Latihan TKA Kelas 6';
    var L = ["Assalamu'alaikum Bapak/Ibu, wali murid dari *" + siswa.nama + "* (kelas " + siswa.kelas + ").", '',
      'Berikut hasil ' + judul, '*' + (P.nama || PK) + '*',
      'Nilai: *' + (nilai == null ? '-' : num(nilai)) + '* (' + (nilai != null && nilai >= KKM ? 'Tuntas' : 'Belum tuntas, KKM ' + KKM) + ')'];
    if (links.hasil) L.push('', '📄 PDF Hasil Jawaban:', links.hasil);
    if (links.peta) L.push('', '🧭 Peta Belajar (materi yang sudah kuat dan yang perlu diperkuat):', links.peta);
    L.push('', 'Mohon Ananda didampingi belajar di rumah. Terima kasih.');
    return L.join('\n');
  }
  function siapkanPDF(rec, siswa, jenis) {
    var key = PK + '|' + rec.nisn + '|' + jenis;
    if (linkCache[key]) return Promise.resolve(linkCache[key]);
    var P = paketAktif();
    var paket = { kode: PK, nama: P.nama || '', mapel: P.mapel || '' };
    var opsi = { judul: (D.pengaturan && D.pengaturan.judul) || 'LATIHAN TKA KELAS 6 MI HUSNAYAIN', gambarDir: C.GAMBAR_DIR };
    var buat = jenis === 'peta'
      ? window.UjianPDF.buatPDFPeta(siswa, paket, D.soal || [], rec, opsi)
      : window.UjianPDF.buatPDFJawaban(siswa, paket, D.soal || [], rec, opsi);
    return Promise.resolve(buat).then(function (f) {
      return api('guru_unggah', { pk: PK, nisn: rec.nisn, jenis: jenis, base64: f.base64 });
    }).then(function (r) {
      if (!r.ok) throw new Error(r.error || 'Gagal mengunggah file.');
      linkCache[key] = r.url; return r.url;
    });
  }
  function tandaiWA(nisn) {
    var w = Date.now();
    waSiap[nisn] = w;
    var rec = hasilByNisn(nisn); if (rec) rec.wa_dibuka = w;
    api('guru_wa_tandai', { items: [{ nisn: nisn, pk: PK, waktu: w }] }).catch(function () {});
  }
  function rOrtu() {
    var rows = hasilNyata().slice().sort(function (a, b) { return String(a.kelas + a.nama).localeCompare(String(b.kelas + b.nama)); });
    var h = '<div class="row"><span class="small">Paket <b>' + esc(PK || '-') + '</b> · ketuk <b>Buat PDF &amp; Tautan WA</b>: dua PDF dibuat lalu diunggah, kemudian tombol WhatsApp muncul. Siswa uji tidak ditampilkan.</span></div>';
    if (!rows.length) { $('#t-ortu').innerHTML = h + '<div class="msg info">Belum ada hasil untuk dikirim ke orang tua.</div>'; return; }
    h += '<div class="tw"><table class="t"><tr><th>No</th><th>Nama</th><th>Kelas</th><th class="n">Nilai</th><th>Status WA</th><th class="noprint">Kirim</th></tr>';
    rows.forEach(function (r, i) {
      var sw = siswaByNisn(r.nisn) || { nama: r.nama, kelas: r.kelas, nisn: r.nisn, wa_ortu: '' };
      var wa = waNorm(sw.wa_ortu);
      var dibuka = Number(r.wa_dibuka) || Number(waSiap[r.nisn]) || 0;
      var status = dibuka ? '<span class="tag ok">✓ terkirim ' + jamStr(dibuka) + '</span>' : '<span class="tag">Belum dikirim</span>';
      var aksi;
      if (!wa) aksi = '<button class="btn sm line" disabled title="Nomor WA orang tua belum ada">Buat PDF &amp; Tautan WA</button> <span class="small">Nomor WA ortu belum ada</span>';
      else aksi = '<button class="btn sm" data-buat="' + esc(r.nisn) + '">Buat PDF &amp; Tautan WA</button> <span data-wa-slot="' + esc(r.nisn) + '"></span>';
      h += '<tr><td>' + (i + 1) + '</td><td>' + esc(r.nama) + '</td><td>' + esc(r.kelas) + '</td><td class="n"><b>' + (r.nilai == null ? '' : num(r.nilai)) + '</b></td><td data-wa-status="' + esc(r.nisn) + '">' + status + '</td><td class="noprint" style="min-width:280px">' + aksi + '</td></tr>';
    });
    var el = $('#t-ortu'); el.innerHTML = h + '</table></div>';
    $$('[data-buat]', el).forEach(function (b) {
      b.onclick = function () {
        var nisn = b.dataset.buat;
        var rec = hasilByNisn(nisn);
        var sw = siswaByNisn(nisn) || { nama: rec.nama, kelas: rec.kelas, nisn: rec.nisn, wa_ortu: '' };
        var wa = waNorm(sw.wa_ortu);
        if (!wa) { toast('Nomor WA orang tua belum ada.'); return; }
        var t0 = b.textContent; b.disabled = true; b.innerHTML = '<span class="spin"></span> Membuat PDF…';
        var links = {};
        siapkanPDF(rec, sw, 'hasil').then(function (u) { links.hasil = u; return siapkanPDF(rec, sw, 'peta'); }).then(function (u) {
          links.peta = u;
          var url = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(pesanWA(sw, rec, links));
          var slot = $('[data-wa-slot="' + nisn + '"]', el);
          if (slot) slot.innerHTML = '<a class="btn sm wa" target="_blank" rel="noopener" href="' + esc(url) + '" data-kirim="' + esc(nisn) + '">Kirim via WhatsApp</a>';
          var a = slot ? $('[data-kirim]', slot) : null;
          if (a) a.onclick = function () {
            tandaiWA(nisn);
            var st = $('[data-wa-status="' + nisn + '"]', el);
            if (st) st.innerHTML = '<span class="tag ok">✓ terkirim ' + jamStr(Date.now()) + '</span>';
          };
          b.disabled = false; b.textContent = 'Buat Ulang PDF & Tautan';
          toast('PDF siap. Ketuk Kirim via WhatsApp.');
        }).catch(function (e) { b.disabled = false; b.textContent = t0; toast(e && e.message ? e.message : 'Gagal membuat PDF.'); });
      };
    });
  }

  /* ---------- Pengaturan ---------- */
  function rPengaturan() {
    var P = D.pengaturan || {};
    var tampil = P.tampilkan_nilai == null ? '-' : (String(P.tampilkan_nilai).toLowerCase() === 'ya' || P.tampilkan_nilai === true || P.tampilkan_nilai === 1 ? 'Ya' : String(P.tampilkan_nilai));
    var h = '<div class="card"><h2>Pengaturan Aplikasi</h2>'
      + '<div class="kv">'
      + '<b>Judul</b><span>' + esc(P.judul || '-') + '</span>'
      + '<b>Folder hasil</b><span>' + esc(P.folder_hasil || '-') + '</span>'
      + '<b>Skor kompleks</b><span>' + esc(P.skor_kompleks == null ? '-' : P.skor_kompleks) + '</span>'
      + '<b>Tampilkan nilai</b><span>' + esc(tampil) + '</span>'
      + '</div>'
      + '<p class="small" style="margin-top:10px">Pengaturan di atas baca-saja dari server. Ubah lewat Google Sheet DB (sheet Pengaturan).</p>'
      + '<div style="height:10px"></div><a class="btn sm sec" target="_blank" rel="noopener" href="https://docs.google.com/spreadsheets/d/1Du9iC4tgmnt_Toff2M5jxPJpwPzECYuttXK2zDhulp4">Buka DB Sheet</a>'
      + '</div>';
    $('#t-pengaturan').innerHTML = h;
  }

  /* ---------- awal ---------- */
  try {
    var p0 = sessionStorage.getItem('g_pin_tka');
    if (p0) { PIN = p0; muat().catch(function () { PIN = ''; try { sessionStorage.removeItem('g_pin_tka'); } catch (x) {} }); }
  } catch (e) {}
})();
