/* ============================================================
   Modul PDF halaman guru — Latihan TKA Kelas 6 (adaptasi PSAS)
   - buatPDFJawaban(siswa, paket, soal, hasil [, opsi])
   - buatPDFPeta(siswa, paket, soal, hasil [, opsi])
   Keduanya mengembalikan Promise<{ nama, base64, blob }>.
   opsi: { judul, gambarDir, unduh } — bila unduh:true file langsung diunduh.
   Library: jsPDF 2.5.1 + jsPDF-AutoTable 3.8.2 (sama dengan PSAS pdf.js),
   dimuat otomatis saat pertama dipakai.
   ============================================================ */
(function (root) {
  'use strict';

  var LIB = [
    ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js'],
    ['https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js', 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js']
  ];
  var NAVY = [22, 50, 79], ORANGE = [232, 93, 4], TEAL = [14, 124, 123];
  var INK = [22, 50, 79], MUTED = [90, 107, 132], LINE = [216, 225, 236];
  var C_OK = [21, 128, 61], C_WARN = [180, 83, 9], C_BAD = [185, 28, 28], C_NONE = [100, 116, 139];
  var WINANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
  var KKM = 70;

  /* ---------- umum ---------- */
  function T(s) {
    s = String(s == null ? '' : s).replace(/\*\*/g, '');
    var map = { '≥': '>=', '≤': '<=', '≠': '!=', '≈': '~', '→': '->', '←': '<-', '↔': '<->', '✓': 'v', '✔': 'v', '✗': 'x', '−': '-', '‐': '-', '‑': '-', '⁄': '/', '∶': ':', 'α': 'alpha', 'β': 'beta', 'π': 'pi', 'Δ': 'delta', '√': 'akar ', '∠': 'sudut ', '△': 'segitiga ', '∞': 'tak hingga', '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁰': '0', ' ': ' ', ' ': ' ', ' ': ' ', '​': '', '﻿': '' };
    var o = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i), code = s.charCodeAt(i);
      if (map.hasOwnProperty(ch)) o += map[ch];
      else if (ch === '\n' || ch === '\t') o += ch === '\t' ? ' ' : ch;
      else if (code < 32) continue;
      else if (code <= 255 || WINANSI_EXTRA.indexOf(ch) >= 0) o += ch;
      else o += '?';
    }
    return o;
  }
  function num(x) { return String(Math.round(Number(x) * 10) / 10).replace('.', ','); }
  function num2(x) { return String(Math.round(Number(x) * 100) / 100).replace('.', ','); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function tgl() { var d = new Date(); return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()); }
  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'siswa'; }
  function kosong(a) { return String(a == null ? '' : a).replace(/[-_,;\s]/g, '') === ''; }
  function parseJson(v) {
    if (v == null) return {};
    if (typeof v === 'object') return v;
    try { var o = JSON.parse(String(v)); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
  }
  function normHasil(hasil) {
    hasil = hasil || {};
    return {
      nilai: hasil.nilai, skor: hasil.skor, total_bobot: hasil.total_bobot,
      durasi_menit: hasil.durasi_menit, selesai: hasil.selesai,
      jawaban: parseJson(hasil.jawaban_json != null ? hasil.jawaban_json : hasil.jawaban),
      skorJson: parseJson(hasil.skor_json != null ? hasil.skor_json : hasil.skor)
    };
  }
  function normPaket(paket) {
    paket = paket || {};
    return { kode: paket.kode || paket.pk || '', nama: paket.nama || '', mapel: paket.mapel || '' };
  }

  /* ---------- muat library ---------- */
  function muatSkrip(urls) {
    return new Promise(function (res, rej) {
      var i = 0;
      (function coba() {
        if (i >= urls.length) { rej(new Error('Gagal memuat pustaka PDF. Periksa koneksi internet lalu coba lagi.')); return; }
        var s = document.createElement('script');
        s.src = urls[i++]; s.async = true;
        s.onload = function () { res(); };
        s.onerror = function () { s.remove(); coba(); };
        document.head.appendChild(s);
      })();
    });
  }
  function siap() {
    if (root.jspdf && root.jspdf.jsPDF && root.jspdf.jsPDF.API && root.jspdf.jsPDF.API.autoTable) return muatLogo().then(function () { return undefined; });
    var p = (root.jspdf && root.jspdf.jsPDF) ? Promise.resolve() : muatSkrip(LIB[0]);
    return p.then(function () { return muatSkrip(LIB[1]); }).then(function () { return muatLogo(); }).then(function () {
      if (!(root.jspdf && root.jspdf.jsPDF && root.jspdf.jsPDF.API.autoTable)) throw new Error('Pustaka PDF tidak lengkap. Muat ulang halaman lalu coba lagi.');
    });
  }

  /* ---------- logika jawaban ---------- */
  function himpunan(s) { var o = {}; String(s || '').split(/[,;\s]+/).forEach(function (x) { if (x) o[x.toUpperCase()] = 1; }); return o; }
  function urutAngka(s) { return Object.keys(himpunan(s)).sort(function (a, b) { return a - b; }); }
  function bsParts(s) { return String(s || '').toUpperCase().split('-').map(function (x) { return x === 'B' || x === 'S' ? x : ''; }); }
  function kataBS(x) { return x === 'B' ? 'B' : x === 'S' ? 'S' : '-'; }
  function teksJawaban(q, ans) {
    if (kosong(ans)) return '(kosong)';
    if (q.tipe === 'pg') return String(ans).trim().toUpperCase();
    if (q.tipe === 'pgk') return urutAngka(ans).join(', ');
    var p = bsParts(ans); return (q.opsi || []).map(function (_, i) { return (i + 1) + ':' + kataBS(p[i]); }).join('  ');
  }
  function teksKunci(q) {
    if (q.tipe === 'pg') return String(q.kunci || '').trim().toUpperCase();
    if (q.tipe === 'pgk') return urutAngka(q.kunci).join(', ');
    var p = bsParts(q.kunci); return (q.opsi || []).map(function (_, i) { return (i + 1) + ':' + kataBS(p[i]); }).join('  ');
  }
  function fraksi(q, H) { var v = H.skorJson[q.no]; return v == null ? 0 : Number(v) || 0; }
  function statusButir(q, H) {
    var ans = H.jawaban[q.no], s = fraksi(q, H);
    if (kosong(ans)) return { label: 'Kosong', warna: C_NONE, fraksi: 0 };
    if (s >= 0.999) return { label: 'Benar', warna: C_OK, fraksi: s };
    if (s > 0) return { label: 'Sebagian', warna: C_WARN, fraksi: s };
    return { label: 'Salah', warna: C_BAD, fraksi: 0 };
  }
  function perMateri(soal, H) {
    var mp = {}, urut = [];
    (soal || []).forEach(function (q) {
      var m = q.materi || 'Umum';
      if (!mp[m]) { mp[m] = { materi: m, bobot: 0, skor: 0, nomor: [], dilatih: [] }; urut.push(m); }
      var o = mp[m], b = Number(q.bobot) || 1;
      o.bobot += b; o.skor += fraksi(q, H) * b; o.nomor.push(q.no);
      if (statusButir(q, H).label !== 'Benar') o.dilatih.push(q.no);
    });
    return urut.map(function (m) { var o = mp[m]; o.p = o.bobot ? Math.min(1, o.skor / o.bobot) : 0; o.pct = Math.round(o.p * 1000) / 10; return o; });
  }

  /* ---------- helper jsPDF ---------- */
  function buatDoc() { var J = root.jspdf.jsPDF; return new J({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true }); }
  function warnaTeks(doc, c) { doc.setTextColor(c[0], c[1], c[2]); }
  function font(doc, size, style, c) { doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size); warnaTeks(doc, c || INK); }
  var LOGO = null;
  function muatLogo() {
    if (LOGO) return Promise.resolve(LOGO);
    return fetch('assets/logo-husnayain.png').then(function (r) { return r.blob(); }).then(function (b) {
      return new Promise(function (res) {
        var fr = new FileReader();
        fr.onload = function () { LOGO = fr.result; res(LOGO); };
        fr.onerror = function () { res(null); };
        fr.readAsDataURL(b);
      });
    }).catch(function () { return null; });
  }
  function band(doc, W, judul, sub) {
    doc.setFillColor(NAVY[0], NAVY[1], NAVY[2]); doc.rect(0, 0, W, 17, 'F');
    doc.setFillColor(ORANGE[0], ORANGE[1], ORANGE[2]); doc.rect(0, 17, W, 1.2, 'F');
    var tx = 14;
    if (LOGO) { try { doc.addImage(LOGO, 'PNG', 8, 2, 14.5, 13); tx = 26; } catch (e) { tx = 14; } }
    font(doc, 11.5, 'bold', [255, 255, 255]); doc.text(T(judul), tx, 7.2);
    font(doc, 8.5, 'normal', [255, 255, 255]); doc.text(T(sub), tx, 13);
  }
  function footer(doc, W, H, kiri) {
    var n = doc.internal.getNumberOfPages();
    for (var i = 1; i <= n; i++) {
      doc.setPage(i); font(doc, 7.5, 'normal', MUTED);
      doc.text(T(kiri), 14, H - 8);
      doc.text('Halaman ' + i + ' dari ' + n, W - 14, H - 8, { align: 'right' });
    }
  }
  function namaPaket(p) { return [p.kode, p.mapel, p.nama].filter(Boolean).join(' · '); }
  function hasilDoc(doc, nama, opsi) {
    var base64 = doc.output('datauristring').split(',')[1];
    var blob = null;
    try { blob = doc.output('blob'); } catch (e) { blob = null; }
    if (opsi && opsi.unduh) doc.save(nama);
    return { nama: nama, base64: base64, blob: blob };
  }

  function teksSoal(s) {
    return T(s).replace(/(\d)\{(\d+)\/(\d+)\}/g, '$1 $2/$3').replace(/\{(\d+)\/(\d+)\}/g, '$1/$2');
  }
  function muatGambarSoal(soal) {
    var peta = {};
    var janji = (soal || []).filter(function (q) { return q.gambar; }).map(function (q) {
      var daftar = String(q.gambar).split(';').map(function (x) { return x.trim(); }).filter(Boolean);
      return Promise.all(daftar.map(function (g) {
        return fetch('gambar/' + g).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) {
          return new Promise(function (res) {
            var fr = new FileReader();
            fr.onload = function () {
              var img = new Image();
              img.onload = function () { res({ url: fr.result, w: img.naturalWidth, h: img.naturalHeight }); };
              img.onerror = function () { res(null); };
              img.src = fr.result;
            };
            fr.onerror = function () { res(null); };
            fr.readAsDataURL(b);
          });
        }).catch(function () { return null; });
      })).then(function (arr) { peta[q.no] = arr.filter(Boolean); });
    });
    return Promise.all(janji).then(function () { return peta; });
  }

  /* ============================================================
     PDF Jawaban: kop, identitas, nilai akhir, tabel per soal
     ============================================================ */
  function buatPDFJawaban(siswa, paket, soal, hasil, opsi) {
    opsi = opsi || {};
    siswa = siswa || {}; soal = soal || [];
    var P = normPaket(paket), H = normHasil(hasil);
    var judul = opsi.judul || 'LATIHAN TKA KELAS 6 MI HUSNAYAIN';
    return siap().then(function () { return muatGambarSoal(soal); }).then(function (GAMBAR) {
      var doc = buatDoc(), W = 210, Hh = 297, M = 14;
      var nilai = H.nilai == null ? null : Number(H.nilai);
      var tuntas = nilai != null && nilai >= KKM;
      band(doc, W, judul, 'Hasil Jawaban Siswa  |  ' + namaPaket(P));
      font(doc, 8, 'normal', MUTED);
      doc.text('Nama', M, 26); doc.text('Kelas / NISN', M, 32); doc.text('Paket', M, 38); doc.text('Selesai', M, 44);
      font(doc, 11.5, 'bold'); doc.text(T(siswa.nama || '-'), M + 30, 26);
      font(doc, 9.5, 'normal');
      doc.text(T((siswa.kelas || '-') + '  /  ' + (siswa.nisn || '-')), M + 30, 32);
      doc.text(T(namaPaket(P)), M + 30, 38);
      doc.text(T(String(H.selesai || '-').split(' GMT')[0] + (H.durasi_menit != null ? '  ·  ' + num(H.durasi_menit) + ' menit' : '')), M + 30, 44);
      var bx = W - M - 46;
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.4); doc.roundedRect(bx, 22, 46, 25, 2, 2, 'S');
      font(doc, 7.5, 'normal', MUTED); doc.text('NILAI AKHIR', bx + 23, 27, { align: 'center' });
      font(doc, 22, 'bold', nilai == null ? MUTED : (tuntas ? C_OK : C_BAD)); doc.text(nilai == null ? '-' : num(nilai), bx + 23, 37.5, { align: 'center' });
      font(doc, 8, 'bold', nilai == null ? MUTED : (tuntas ? C_OK : C_BAD));
      doc.text(nilai == null ? '' : (tuntas ? 'TUNTAS (KKM ' + KKM + ')' : 'BELUM TUNTAS (KKM ' + KKM + ')'), bx + 23, 43.5, { align: 'center' });
      if (H.skor != null && H.total_bobot != null) { font(doc, 9, 'normal'); doc.text(T('Skor: ' + num2(H.skor) + ' dari ' + num2(H.total_bobot)), M, 52); }
      var body = soal.map(function (q) {
        var st = statusButir(q, H), b = Number(q.bobot) || 1;
        return [String(q.no), T(q.materi || ''), T(teksJawaban(q, H.jawaban[q.no])), T(teksKunci(q)), num2(st.fraksi * b) + ' / ' + num2(b), st.label];
      });
      doc.autoTable({
        startY: 56, margin: { left: M, right: M, top: 16, bottom: 16 },
        head: [['No', 'Materi', 'Jawaban siswa', 'Kunci', 'Skor', 'Keterangan']], body: body,
        styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.6, lineColor: LINE, lineWidth: 0.2, textColor: INK, valign: 'middle' },
        headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [244, 246, 249] },
        columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 1: { cellWidth: 50 }, 2: { cellWidth: 40 }, 3: { cellWidth: 40 }, 4: { cellWidth: 20, halign: 'center' }, 5: { cellWidth: 22, halign: 'center' } },
        didParseCell: function (d) {
          if (d.section !== 'body') return;
          var q = soal[d.row.index]; if (!q) return;
          var st = statusButir(q, H);
          if (d.column.index === 5) { d.cell.styles.textColor = st.warna; d.cell.styles.fontStyle = 'bold'; }
          if (d.column.index === 2) d.cell.styles.textColor = st.label === 'Benar' ? C_OK : (st.label === 'Kosong' ? C_NONE : C_BAD);
          if (d.column.index === 3) { d.cell.styles.textColor = C_OK; d.cell.styles.fontStyle = 'bold'; }
        }
      });
      /* ---------- Lembar soal + jawaban anak + kunci + pembahasan + materi ---------- */
      var CW = W - 2 * M, BOT = 16;
      var ctx = { y: doc.lastAutoTable.finalY + 8 };
      function pastikan(h) { if (ctx.y + h > Hh - BOT) { doc.addPage(); ctx.y = 18; } }
      function tulis(t, o) {
        o = o || {}; var sz = o.size || 9.5, lh = sz * 0.47, x = M + (o.indent || 0), w = CW - (o.indent || 0);
        doc.splitTextToSize(teksSoal(t), w).forEach(function (l) { pastikan(lh + 0.5); font(doc, sz, o.style || 'normal', o.warna || INK); doc.text(l, x, ctx.y); ctx.y += lh; });
        ctx.y += (o.after == null ? 1 : o.after);
      }
      pastikan(16);
      font(doc, 12, 'bold', NAVY); doc.text('Lembar Soal, Jawaban, dan Pembahasan', M, ctx.y); ctx.y += 3;
      doc.setDrawColor(ORANGE[0], ORANGE[1], ORANGE[2]); doc.setLineWidth(0.6); doc.line(M, ctx.y, M + CW, ctx.y); ctx.y += 6;
      tulis('Setiap nomor memuat soal, jawaban Ananda, kunci jawaban, materi, dan pembahasan (konsep, cara, trik) agar bisa dipakai sebagai bahan belajar di rumah.', { size: 8.5, warna: MUTED, after: 3 });
      var HURUF = 'ABCDEFGH';
      soal.forEach(function (q) {
        var st = statusButir(q, H), b = Number(q.bobot) || 1;
        var ans = H.jawaban[q.no];
        pastikan(12);
        font(doc, 10.5, 'bold', NAVY);
        doc.text(T('Nomor ' + q.no + (q.materi ? '  |  Materi: ' + q.materi : '')), M, ctx.y);
        font(doc, 9, 'bold', st.warna);
        doc.text(st.label + '  (' + num2(st.fraksi * b) + '/' + num2(b) + ')', W - M, ctx.y, { align: 'right' });
        ctx.y += 2.5;
        doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.3); doc.line(M, ctx.y, M + CW, ctx.y); ctx.y += 5;
        var bagian = String(q.soal || '').split('[GAMBAR]');
        tulis(bagian[0], { size: 9.5, after: 1.5 });
        var gs = GAMBAR[q.no] || [];
        gs.forEach(function (g, i) {
          var gw = Math.min(100, CW), gh = gw * g.h / g.w;
          if (gh > 65) { gh = 65; gw = gh * g.w / g.h; }
          pastikan(gh + 4);
          try { doc.addImage(g.url, g.url.indexOf('image/png') >= 0 ? 'PNG' : 'JPEG', M, ctx.y, gw, gh); ctx.y += gh + 3; } catch (e) {}
          if (i + 1 < bagian.length && String(bagian[i + 1]).trim()) tulis(bagian[i + 1], { size: 9.5, after: 1.5 });
        });
        for (var j = gs.length + 1; j < bagian.length; j++) {
          if (String(bagian[j]).trim()) tulis(bagian[j], { size: 9.5, after: 1.5 });
        }
        (q.opsi || []).forEach(function (op, i) {
          var lab = q.tipe === 'pg' ? HURUF.charAt(i) + '. ' : (i + 1) + '. ';
          tulis(lab + op, { size: 9.5, indent: 4, after: 0.6 });
        });
        ctx.y += 1;
        tulis('Jawaban Ananda: ' + teksJawaban(q, ans), { size: 9.5, style: 'bold', warna: st.label === 'Benar' ? C_OK : (st.label === 'Kosong' ? C_NONE : C_BAD), after: 0.6 });
        tulis('Kunci jawaban: ' + teksKunci(q), { size: 9.5, style: 'bold', warna: C_OK, after: 1.5 });
        if (q.pembahasan) {
          tulis('Pembahasan:', { size: 9.5, style: 'bold', warna: NAVY, after: 0.6 });
          String(q.pembahasan).split(/\n+/).forEach(function (baris) {
            baris = baris.trim(); if (!baris) return;
            var m = baris.match(/^(Konsep|Cara|Trik|Langkah|Jawaban):\s*(.*)$/);
            if (m) {
              tulis(m[1] + ':', { size: 9.5, style: 'bold', indent: 4, after: 0.4 });
              tulis(m[2], { size: 9.5, indent: 4, after: 1 });
            } else {
              tulis(baris, { size: 9.5, indent: 4, after: 1 });
            }
          });
        }
        ctx.y += 3;
      });
      footer(doc, W, Hh, judul + '  |  ' + (P.kode || ''));
      var nama = opsi.namaFile || ('hasil-jawaban-' + (P.kode || 'paket').toLowerCase() + '-' + slug(siswa.nama) + '-' + tgl() + '.pdf');
      return hasilDoc(doc, nama, opsi);
    });
  }

  /* ============================================================
     PDF Peta Belajar: penguasaan per materi + daftar perlu/kuat
     ============================================================ */
  function buatPDFPeta(siswa, paket, soal, hasil, opsi) {
    opsi = opsi || {};
    siswa = siswa || {}; soal = soal || [];
    var P = normPaket(paket), H = normHasil(hasil);
    var judul = opsi.judul || 'LATIHAN TKA KELAS 6 MI HUSNAYAIN';
    return siap().then(function () {
      var doc = buatDoc(), W = 210, Hh = 297, M = 14, CW = W - 2 * M, BOT = 16;
      var nilai = H.nilai == null ? null : Number(H.nilai);
      var mm = perMateri(soal, H);
      var kuat = mm.filter(function (m) { return m.pct >= 70; }).sort(function (a, b) { return b.pct - a.pct; });
      var perlu = mm.filter(function (m) { return m.pct < 70; }).sort(function (a, b) { return a.pct - b.pct; });
      var ctx = { y: 0 };
      function pastikan(h) { if (ctx.y + h > Hh - BOT) { doc.addPage(); ctx.y = 18; } }
      function judulBagian(t) { pastikan(14); ctx.y += 3; font(doc, 11, 'bold', NAVY); doc.text(T(t), M, ctx.y); ctx.y += 2; doc.setDrawColor(ORANGE[0], ORANGE[1], ORANGE[2]); doc.setLineWidth(0.5); doc.line(M, ctx.y, M + CW, ctx.y); ctx.y += 5; }
      function teks(t, o) {
        o = o || {}; var sz = o.size || 9.5, lh = sz * 0.46, x = M + (o.indent || 0), w = CW - (o.indent || 0);
        doc.splitTextToSize(T(t), w).forEach(function (l) { pastikan(lh + 0.5); font(doc, sz, o.style || 'normal', o.warna || INK); doc.text(l, x, ctx.y); ctx.y += lh; });
        ctx.y += (o.after == null ? 1.2 : o.after);
      }
      function butir(t, o) {
        o = o || {}; pastikan(6);
        doc.setFillColor(TEAL[0], TEAL[1], TEAL[2]);
        if (doc.circle) doc.circle(M + 1.6, ctx.y - 1.1, 0.7, 'F'); else doc.rect(M + 1, ctx.y - 1.6, 1, 1, 'F');
        teks(t, { indent: 5, size: o.size, style: o.style, warna: o.warna, after: 1.4 });
      }
      band(doc, W, judul, 'Peta Belajar Siswa  |  ' + namaPaket(P));
      font(doc, 8, 'normal', MUTED); doc.text('Nama', M, 26); doc.text('Kelas / NISN', M, 32); doc.text('Paket', M, 38);
      font(doc, 12, 'bold'); doc.text(T(siswa.nama || '-'), M + 30, 26);
      font(doc, 9.5, 'normal'); doc.text(T((siswa.kelas || '-') + '  /  ' + (siswa.nisn || '-')), M + 30, 32); doc.text(T(namaPaket(P)), M + 30, 38);
      var bx = W - M - 46;
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.4); doc.roundedRect(bx, 22, 46, 22, 2, 2, 'S');
      font(doc, 7.5, 'normal', MUTED); doc.text('NILAI', bx + 23, 27, { align: 'center' });
      font(doc, 21, 'bold', nilai == null ? MUTED : (nilai >= KKM ? C_OK : C_BAD)); doc.text(nilai == null ? '-' : num(nilai), bx + 23, 37, { align: 'center' });
      font(doc, 7, 'normal', MUTED); doc.text('KKM ' + KKM + (nilai == null ? '' : (nilai >= KKM ? '  |  TUNTAS' : '  |  BELUM TUNTAS')), bx + 23, 41.7, { align: 'center' });
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.line(M, 47, W - M, 47);
      ctx.y = 53;
      teks('Peta ini menunjukkan penguasaan Ananda pada tiap materi dari satu kali latihan. Materi dengan penguasaan 70% ke atas tergolong sudah kuat; di bawah 70% perlu dipelajari lagi.', { size: 8.5, warna: MUTED, after: 2 });

      judulBagian('Penguasaan per materi');
      var BX = M + 74, BW = 48;
      mm.slice().sort(function (a, b) { return a.pct - b.pct; }).forEach(function (m) {
        var warna = m.pct >= 70 ? C_OK : (m.pct >= 40 ? C_WARN : C_BAD);
        var lab = doc.splitTextToSize(T(m.materi), 70), baris = Math.max(lab.length * 4, 5);
        var det = 'Soal nomor ' + m.nomor.join(', ') + '.' + (m.dilatih.length ? ' Perlu dilatih ulang: nomor ' + m.dilatih.join(', ') + '.' : ' Semua benar.');
        var dl = doc.splitTextToSize(T(det), CW - 4);
        pastikan(baris + dl.length * 3.4 + 4);
        var y = ctx.y;
        font(doc, 9, 'normal'); lab.forEach(function (l, i) { doc.text(l, M, y + i * 4); });
        doc.setFillColor(LINE[0], LINE[1], LINE[2]); doc.rect(BX, y - 3, BW, 3.8, 'F');
        doc.setFillColor(warna[0], warna[1], warna[2]); if (m.p > 0) doc.rect(BX, y - 3, BW * m.p, 3.8, 'F');
        doc.setDrawColor(INK[0], INK[1], INK[2]); doc.setLineWidth(0.5); doc.line(BX + BW * 0.7, y - 4, BX + BW * 0.7, y + 1.4);
        font(doc, 9, 'bold', warna); doc.text(num(m.pct) + '%', BX + BW + 3, y);
        font(doc, 8, 'bold', warna); doc.text(m.pct >= 70 ? 'Sudah kuat' : 'Perlu belajar', BX + BW + 16, y);
        ctx.y = y + baris;
        font(doc, 7.5, 'normal', MUTED); dl.forEach(function (l) { doc.text(l, M + 2, ctx.y); ctx.y += 3.4; });
        doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.2); doc.line(M, ctx.y, M + CW, ctx.y); ctx.y += 4;
      });
      teks('Garis hitam pada batang = batas 70%.', { size: 7.8, warna: MUTED, after: 2 });

      judulBagian('Materi yang perlu dipelajari lagi (< 70%)');
      if (perlu.length) perlu.forEach(function (m) { butir(m.materi + ' (' + num(m.pct) + '%) — latih kembali soal nomor ' + (m.dilatih.join(', ') || m.nomor.join(', ')) + '.'); });
      else teks('Tidak ada. Semua materi sudah mencapai 70% ke atas.', { warna: C_OK, style: 'bold' });

      judulBagian('Materi yang sudah kuat (>= 70%)');
      if (kuat.length) kuat.forEach(function (m) { butir(m.materi + ' (' + num(m.pct) + '%) — pertahankan, soal nomor ' + m.nomor.join(', ') + '.'); });
      else teks('Belum ada materi yang mencapai 70%. Mulai dari materi yang paling mendekati pada daftar di atas.', { warna: MUTED });

      judulBagian('Panduan singkat untuk orang tua');
      butir('Dampingi Ananda berlatih 15-20 menit per hari pada materi yang perlu dipelajari lagi, mulai dari persentase terendah.');
      butir('Ajak Ananda menjelaskan kembali dengan kata-katanya sendiri; bila bisa menjelaskan, berarti konsepnya sudah dipahami.');
      butir('Berikan apresiasi atas usaha Ananda dan hindari membandingkan dengan teman.');
      footer(doc, W, Hh, judul + '  |  Peta Belajar ' + (P.kode || ''));
      var nama = opsi.namaFile || ('peta-belajar-' + (P.kode || 'paket').toLowerCase() + '-' + slug(siswa.nama) + '-' + tgl() + '.pdf');
      return hasilDoc(doc, nama, opsi);
    });
  }

  root.UjianPDF = { buatPDFJawaban: buatPDFJawaban, buatPDFPeta: buatPDFPeta, siap: siap };
  root.buatPDFJawaban = buatPDFJawaban;
  root.buatPDFPeta = buatPDFPeta;
})(typeof window !== 'undefined' ? window : globalThis);
