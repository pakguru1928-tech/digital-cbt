/* m-nilai.js — Nilai & verifikasi (W-17), Koreksi esai (W-30), Laporan & analisis (W-18),
 * Nilai & ekspor e-Rapor (W-26), dan Beranda kepala sekolah (W-31).
 * Statistik, grafik, dan file Excel dihitung di browser dari satu panggilan rekap (PRD 4.4, 8.5).
 */
(function () {
  'use strict';
  var PN = window.PANEL, $ = PN.$, esc = PN.esc, ikon = PN.ikon;
  var N = { rekap: {}, ujian: null, pilih: {}, kelas: {}, hanyaEsai: false };
  var HURUF = 'ABCDEFGHIJ';
  document.addEventListener('cbt:ganti-peran', function () { N.rekap = {}; N.ujian = null; N.pilih = {}; N.kelas = {}; });
  var WARNA = ['#3B5BDB', '#0D9488']; // divalidasi: CVD & kontras lulus (dataviz validate_palette)
  var ALUR = ['Selesai', 'Dikoreksi', 'Terverifikasi', 'Dipublikasi'];

  function muatUjian() {
    return PN.panggil('daftarUjian', {}).then(function (r) { if (!r.ok) throw new Error(r.pesan); N.ujian = r.data.ujian; return N.ujian; });
  }
  function muatRekap(id, segar) {
    if (N.rekap[id] && !segar) return Promise.resolve(N.rekap[id]);
    return PN.panggil('rekapNilai', { id_ujian: id }, { timeout: 180000 }).then(function (r) { if (!r.ok) throw new Error(r.pesan); N.rekap[id] = r.data; return r.data; });
  }
  function galat(e) { PN.konten().innerHTML = '<section class="kartu-blok"><div class="kosong-isi">' + ikon('alert') + '<p><b>' + esc(e.message || e) + '</b></p></div></section>'; }
  function f1(n) { return n === null || n === undefined || isNaN(n) ? '-' : (Math.round(n * 100) / 100).toLocaleString('id-ID'); }

  /** Nilai akhir yang dilaporkan sesuai aturan remedial di Pengaturan. */
  function nilaiAkhir(p, aturan, batas) {
    if (p.nilai === null) return null;
    if (p.remedial === null || p.remedial === undefined) return p.nilai;
    if (aturan === 'tertinggi') return Math.max(p.nilai, p.remedial);
    if (aturan === 'kkm') return Math.max(p.nilai, Math.min(p.remedial, batas));
    return p.remedial;
  }

  function statistik(rows, batas, aturan) {
    var v = rows.map(function (p) { return nilaiAkhir(p, aturan, batas); }).filter(function (x) { return x !== null; });
    if (!v.length) return { n: 0 };
    var jml = v.reduce(function (a, b) { return a + b; }, 0);
    return { n: v.length, rata: jml / v.length, min: Math.min.apply(null, v), maks: Math.max.apply(null, v), tuntas: v.filter(function (x) { return x >= batas; }).length };
  }

  function pillNilai(s) {
    var k = { 'Dikoreksi': 'pill-info', 'Menunggu esai': 'pill-warn', 'Terverifikasi': 'pill-ok', 'Dipublikasi': 'pill-done', 'Final': 'pill-dark' }[s] || 'pill-idle';
    return s ? '<span class="pill ' + k + '">' + esc(s) + '</span>' : '';
  }

  // =========================================================================
  // W-17 Nilai & verifikasi — v1.2.7: dipisah per kelas, skor asli (poin), koreksi per siswa
  // =========================================================================
  function urutRombel(a, b) { return String(a).localeCompare(String(b), 'id', { numeric: true }); }
  function daftarRombel(R) { return R.peserta.map(function (p) { return p.rombel; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).sort(urutRombel); }
  /** Kelas yang sedang dipilih untuk ujian ini ('' = semua kelas). Bawaan: kelas pertama. */
  function kelasDipilih(id, daftar) {
    var k = N.pilih[id];
    if (k === '' && daftar.length > 1) return '';
    return daftar.indexOf(k) > -1 ? k : (daftar[0] || '');
  }
  function urutNama(a, b) { return a.nama.localeCompare(b.nama); }
  function hrefKoreksi(id, rb, pid) { return '#/nilai/' + encodeURIComponent(id) + '/koreksi/' + encodeURIComponent(rb) + (pid ? '/' + encodeURIComponent(pid) : ''); }

  function halamanNilai(bagian) {
    if (bagian[0] && bagian[1] === 'esai' && bagian[2]) return halamanEsai(bagian[0], bagian[2], bagian[3] || '');
    if (bagian[0] && bagian[1] === 'koreksi' && bagian[2]) return halamanKoreksi(bagian[0], bagian[2], bagian[3] || '');
    if (bagian[0]) {
      if (bagian[1] === 'kelas' && bagian[2] !== undefined) N.pilih[bagian[0]] = bagian[2] === 'semua' ? '' : bagian[2];
      return detailNilai(bagian[0]);
    }
    PN.judul(PN.P.peran === 'admin' ? 'Nilai & e-Rapor' : 'Nilai & Koreksi');
    PN.konten().innerHTML = PN.bannerMode() + '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Ujian yang sudah selesai</h2><p>Koreksi otomatis berjalan setelah semua sesi ditutup dan masa tenggang berakhir. Pilih kelas untuk mengoreksi.</p></div></div><div id="nl-daftar"><div style="padding:20px"><div class="kerangka-muat"></div></div></div></section>';
    muatUjian().then(function (u) {
      var d = u.filter(function (x) { return ['Selesai', 'Dikoreksi', 'Terverifikasi', 'Dipublikasi', 'Berlangsung'].indexOf(x.status) > -1; });
      var el = $('nl-daftar'); if (!el) return;
      el.innerHTML = d.length ? '<div class="kartu-ujian-list">' + d.map(function (x) {
        return '<div class="kartu-ujian"><div><h3>' + esc(x.nama) + ' ' + window.MADMIN.pillStatusUjian(x.status) + '</h3><p>' + esc(x.jenis) + ' · ' + esc(x.mapel) + ' · ' + PN.tanggal(x.tanggal) + ' · ' +
          x.sesi.reduce(function (a, s) { return a + s.jumlah; }, 0) + ' peserta' + (x.sanggah_sampai ? ' · masa sanggah sampai ' + PN.tanggal(x.sanggah_sampai) : '') + '</p>' +
          '<div class="kelas-ringkas" data-ringkas="' + esc(x.id) + '"></div></div>' +
          '<div class="baris-aksi"><a class="btn btn-primary btn-sm" href="#/nilai/' + encodeURIComponent(x.id) + '">Buka</a></div></div>';
      }).join('') + '</div>' : '<div class="kosong-isi">' + ikon('chart') + '<p><b>Belum ada ujian yang selesai.</b></p></div>';
      if (!d.length) return;
      // ringkasan per kelas: berapa yang sudah dinilai dan berapa esai yang menunggu dikoreksi
      PN.panggil('ringkasNilai', { id_ujian: d.map(function (x) { return x.id; }) }).then(function (r) {
        if (!r.ok) return;
        Object.keys(r.data.ujian).forEach(function (id) {
          var w = document.querySelector('[data-ringkas="' + id.replace(/"/g, '') + '"]'), k = r.data.ujian[id]; if (!w) return;
          w.innerHTML = Object.keys(k).sort(urutRombel).map(function (rb) {
            var x = k[rb], kelas = x.esai ? 'perlu' : x.pub >= x.n ? 'beres' : '';
            return '<a class="chip-kelas ' + kelas + '" href="#/nilai/' + encodeURIComponent(id) + '/kelas/' + encodeURIComponent(rb) + '"><b>' + esc(rb) + '</b>' +
              (x.esai ? x.esai + ' perlu dikoreksi' : x.pub >= x.n ? 'dipublikasi' : x.verif + x.pub >= x.n ? 'terverifikasi' : x.n + ' dinilai') + '</a>';
          }).join('');
        });
      });
    }, galat);
  }

  function detailNilai(id) {
    PN.judul('Nilai Ujian', PN.P.peran === 'admin' ? 'Nilai & e-Rapor' : 'Nilai & Koreksi');
    var hash = location.hash, ada = N.rekap[id];
    PN.konten().innerHTML = PN.bannerMode() + '<p><a class="btn btn-ghost btn-sm" href="#/nilai">' + ikon('arrow-l', 'ic-sm') + 'Kembali</a></p><div id="nd-isi"><div class="kartu-blok" style="padding:20px"><div class="kerangka-muat"></div><p class="muted kecil">Menghitung nilai dari Rekaman Jawaban…</p></div></div>';
    // v1.2.7: tampilkan rekap terakhir yang diingat dulu, lalu perbarui dari server
    if (ada) renderNilai(ada);
    muatRekap(id, true).then(function (R) { if (location.hash === hash || location.hash.indexOf('#/nilai/' + encodeURIComponent(id)) === 0) renderNilai(R); },
      function (e) { if (!ada && $('nd-isi')) $('nd-isi').innerHTML = '<div class="alert alert-danger">' + ikon('alert') + '<span>' + esc(e.message) + '</span></div>'; else if (ada) PN.toast(e.message, 'danger'); });
  }

  function renderNilai(R) {
    var U = R.ujian, guru = U.boleh_ubah, el = $('nd-isi'); if (!el) return;
    var semuaRombel = daftarRombel(R), rombel = kelasDipilih(U.id, semuaRombel);
    var rows = R.peserta.filter(function (p) { return !rombel || p.rombel === rombel; }).sort(function (a, b) { return rombel ? urutNama(a, b) : urutRombel(a.rombel, b.rombel) || urutNama(a, b); });
    var st = statistik(rows, U.batas_tuntas, R.aturan_remedial);
    var esaiSoal = R.soal.filter(function (q) { return q.jenis === 'ESAI'; }).map(function (q) {
      var ikut = rows.filter(function (p) { return p.per && p.per.hasOwnProperty(q.id); });
      return { id: q.id, no: q.no, maks: q.maks, total: ikut.length, belum: ikut.filter(function (p) { return p.per[q.id] === null; }).length };
    });
    var menungguEsai = rows.filter(function (p) { return p.esai_pending > 0 || p.status === 'Menunggu esai'; }).length;
    var bolehVerif = guru && rows.some(function (p) { return p.status === 'Dikoreksi'; }) && !menungguEsai;
    var bolehPub = guru && rows.some(function (p) { return p.status === 'Terverifikasi'; });
    var bisaPeriksa = function (p) { return U.rekaman && p.ditutup !== false && (p.nilai !== null || p.kumpul) && p.kehadiran !== 'Tidak hadir'; };
    var perlu = rows.filter(function (p) { return bisaPeriksa(p) && (p.esai_pending > 0 || p.status === 'Menunggu esai'); });
    var langkah = ALUR.indexOf(U.status), lbl = rombel ? ' kelas ' + esc(rombel) : (semuaRombel.length > 1 ? ' semua kelas' : '');
    var hitungKelas = function (rb) { var x = R.peserta.filter(function (p) { return p.rombel === rb; }); return { n: x.length, esai: x.filter(function (p) { return p.esai_pending > 0 || p.status === 'Menunggu esai'; }).length }; };
    el.innerHTML = '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>' + esc(U.nama) + '</h2><p>' + esc(U.jenis) + ' · ' + esc(U.mapel) + ' · batas tuntas ' + U.batas_tuntas + ' · ' + PN.tanggal(U.tanggal) +
      (U.sanggah_sampai ? ' · masa sanggah sampai ' + PN.tanggalJam(U.sanggah_sampai) : '') + '</p></div>' +
      '<div class="baris-aksi"><a class="btn btn-secondary btn-sm" href="#/laporan/' + encodeURIComponent(U.id) + '">' + ikon('chart', 'ic-sm') + 'Laporan</a>' +
      '<button class="btn btn-secondary btn-sm" id="nd-erapor">' + ikon('download', 'ic-sm') + 'Ekspor e-Rapor</button></div></div>' +
      '<ul class="status-langkah" style="padding:14px 20px 0">' + ALUR.map(function (s, i) { return '<li class="' + (i < langkah ? 'lewat' : i === langkah ? 'kini' : '') + '">' + s + '</li>'; }).join('') + '</ul>' +
      (semuaRombel.length ? '<nav class="tab-bar tab-kelas" style="margin:14px 20px 0" aria-label="Pilih kelas">' + semuaRombel.map(function (rb) {
        var k = hitungKelas(rb);
        return '<button type="button" data-kelas="' + esc(rb) + '" class="' + (rombel === rb ? 'aktif' : '') + '">' + esc(rb) + ' <span class="jumlah">' + k.n + '</span>' + (k.esai ? '<span class="jumlah perlu" title="Esai belum dinilai">' + k.esai + ' esai</span>' : '') + '</button>';
      }).join('') + (semuaRombel.length > 1 ? '<button type="button" data-kelas="" class="' + (!rombel ? 'aktif' : '') + '">Semua kelas</button>' : '') + '</nav>' : '') +
      '<div class="alur-nilai">' +
      (guru && U.rekaman && rows.some(bisaPeriksa) ? '<a class="btn btn-primary" href="' + hrefKoreksi(U.id, (perlu[0] || rows.filter(bisaPeriksa)[0]).rombel, (perlu[0] || rows.filter(bisaPeriksa)[0]).id) + '">' + ikon('edit', 'ic-sm') +
        (perlu.length ? 'Mulai koreksi (' + perlu.length + ' siswa)' : 'Periksa jawaban') + '</a>' : '') +
      (U.boleh_koreksi && (guru || PN.P.peran === 'admin') ? '<button class="btn btn-secondary" id="nd-koreksi">' + ikon('refresh', 'ic-sm') + (R.peserta.some(function (p) { return p.nilai !== null; }) ? 'Hitung ulang nilai' : 'Koreksi sekarang') + '</button>' : '') +
      (guru ? '<button class="btn btn-secondary" id="nd-verif"' + (bolehVerif ? '' : ' disabled') + '>' + ikon('check-c', 'ic-sm') + 'Verifikasi' + lbl + '</button>' +
        '<button class="btn btn-secondary" id="nd-pub"' + (bolehPub ? '' : ' disabled') + '>' + ikon('send', 'ic-sm') + 'Publikasikan' + lbl + '</button>' : '<span class="pill pill-warn">' + ikon('eye') + 'Lihat saja</span>') +
      '<span class="spasi"></span><button class="btn btn-secondary" id="nd-cetak">' + ikon('printer', 'ic-sm') + 'Cetak nilai' + lbl + '</button></div>' +
      (R.perlu_hitung_ulang && U.boleh_koreksi ? '<div style="padding:0 20px 16px"><div class="alert alert-warn">' + ikon('refresh') + '<span><b>' + R.perlu_hitung_ulang + ' nilai tersimpan belum memakai aturan terbaru</b> (poin esai = skor maksimal rubrik × bobot). Tekan <b>Hitung ulang nilai</b> sekali agar semua nilai siswa memakai aturan yang sama.</span></div></div>' : '') +
      (menungguEsai ? '<div style="padding:0 20px 16px"><div class="alert alert-warn">' + ikon('edit') + '<span><b>' + menungguEsai + ' siswa' + lbl + ' masih punya jawaban esai yang belum dinilai.</b> Tekan <b>Mulai koreksi</b> untuk menilai per siswa, atau nilai per soal di bawah. Nilai baru bisa diverifikasi setelah semua esai dinilai.</span></div></div>' : '') +
      (esaiSoal.length ? '<div class="tugas" style="padding-top:0">' + esaiSoal.map(function (e) {
        var sudah = e.total - e.belum;
        return '<div class="tugas-item"><div><h3>Esai soal ' + e.no + ' <span class="muted kecil">(maks ' + f1(e.maks) + ' poin)</span></h3><p>' + sudah + ' dari ' + e.total + ' dinilai' + lbl + '</p><div class="batang-progres" style="width:220px;margin-top:6px"><i style="width:' + (e.total ? Math.round(sudah / e.total * 100) : 100) + '%"></i></div></div>' +
          (guru && U.rekaman ? '<a class="btn btn-secondary btn-sm" href="#/nilai/' + encodeURIComponent(U.id) + '/esai/' + encodeURIComponent(e.id) + (rombel ? '/' + encodeURIComponent(rombel) : '') + '">Nilai per soal</a>' : '') + '</div>';
      }).join('') + '</div>' : '') + '</section>' +
      '<div class="kartu-angka"><div class="angka"><div class="angka-kepala">Peserta dinilai' + ikon('users') + '</div><b>' + (st.n || 0) + '</b><small>dari ' + rows.length + ' terjadwal' + lbl + '</small></div>' +
      '<div class="angka"><div class="angka-kepala">Rata-rata' + ikon('chart') + '</div><b>' + f1(st.rata) + '</b><small>terendah ' + f1(st.min) + ' · tertinggi ' + f1(st.maks) + '</small></div>' +
      '<div class="angka ok"><div class="angka-kepala">Tuntas' + ikon('check-c') + '</div><b>' + (st.n ? Math.round(st.tuntas / st.n * 100) + '%' : '-') + '</b><small>' + (st.tuntas || 0) + ' siswa ≥ ' + U.batas_tuntas + '</small></div>' +
      '<div class="angka warn"><div class="angka-kepala">Belum tuntas' + ikon('alert') + '</div><b>' + (st.n ? st.n - st.tuntas : 0) + '</b><small>calon peserta remedial</small></div></div>' +
      '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Rekap nilai' + lbl + '</h2><p>Skor = jumlah poin ÷ poin maksimal; nilai = skor × 100.' + (U.rekaman ? ' Tekan <b>Periksa</b> untuk melihat jawaban dan menulis skor.' : ' (Rekaman Jawaban sudah dihapus)') + '</p></div><button class="btn btn-secondary btn-sm" id="nd-excel">' + ikon('download', 'ic-sm') + 'Unduh Excel</button></div>' +
      '<div class="tabel-gulir"><table class="tabel tabel-ringkas tabel-responsif"><thead><tr><th class="no">No</th><th>Nama</th>' + (rombel ? '' : '<th>Kelas</th>') + '<th>Kehadiran</th><th class="kanan">Terjawab</th><th class="kanan">Skor</th><th class="kanan">Nilai</th><th class="kanan">Remedial</th><th>Status</th><th></th></tr></thead><tbody>' +
      rows.map(function (p, i) {
        var akhir = nilaiAkhir(p, R.aturan_remedial, U.batas_tuntas), bisa = bisaPeriksa(p), esaiBelum = p.esai_pending > 0 || p.status === 'Menunggu esai';
        return '<tr data-p="' + esc(p.id) + '" data-rb="' + esc(p.rombel) + '" style="cursor:' + (bisa ? 'pointer' : 'default') + '"><td class="no tnum" data-l="No">' + (i + 1) + '</td><td class="utama-sel"><b>' + esc(p.nama) + '</b><span class="sub">NIS ' + esc(p.nis || '-') + (p.kode ? ' · kode ' + esc(p.kode) : '') + '</span></td>' +
          (rombel ? '' : '<td data-l="Kelas">' + esc(p.rombel) + '</td>') +
          '<td data-l="Hadir">' + (p.kehadiran === 'Tidak hadir' ? '<span class="pill pill-idle">Tidak hadir</span>' : p.kehadiran === 'Susulan' ? '<span class="pill pill-info">Susulan</span>' : p.kumpul === 'terlambat' ? '<span class="pill pill-warn">Terlambat</span>' : p.kumpul === 'dikumpulkan' ? '<span class="pill pill-info">Dikumpulkan pengawas</span>' : p.nilai !== null || p.kumpul ? '<span class="pill pill-ok">Hadir</span>' : '-') +
          (p.keluar >= 3 ? ' <span class="pill pill-danger" title="Keluar halaman">' + p.keluar + '× keluar</span>' : '') + '</td>' +
          '<td class="kanan tnum" data-l="Terjawab">' + (p.jumlah ? p.dijawab + '/' + p.jumlah : '-') + '</td>' +
          '<td class="kanan tnum" data-l="Skor">' + (p.skor !== null && p.maks ? f1(p.skor) + ' / ' + f1(p.maks) : '-') + '</td>' +
          '<td class="kanan tnum" data-l="Nilai"><b class="' + (akhir === null ? '' : akhir >= U.batas_tuntas ? 'nilai-tuntas' : 'nilai-remed') + '">' + f1(p.nilai) + '</b></td><td class="kanan tnum" data-l="Remedial">' + f1(p.remedial) + '</td>' +
          '<td data-l="Status">' + pillNilai(esaiBelum ? 'Menunggu esai' : p.status) + '</td>' +
          '<td class="aksi">' + (bisa ? '<a class="btn ' + (esaiBelum && guru ? 'btn-primary' : 'btn-secondary') + ' btn-sm" href="' + hrefKoreksi(U.id, p.rombel, p.id) + '">' + (esaiBelum && guru ? 'Koreksi' : 'Periksa') + '</a>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div></section>' +
      (R.soal.length && R.soal[0].kunci !== undefined ? '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Soal &amp; kunci (dari snapshot paket)</h2><p>Bila kunci ternyata salah, ubah di sini selama masa sanggah: nilai semua siswa dihitung ulang dan perubahan tercatat di LogAudit.</p></div></div>' +
        '<div class="tabel-gulir"><table class="tabel tabel-ringkas"><thead><tr><th>No</th><th>Jenis</th><th>Kunci</th><th class="kanan">Poin maks</th><th>Kesukaran</th><th>Daya beda</th><th></th></tr></thead><tbody>' +
        R.soal.map(function (q) {
          var a = R.analisis[q.id];
          return '<tr><td>' + q.no + '</td><td><span class="label-jenis">' + q.jenis + '</span></td><td class="kecil">' + esc(ringkasKunci(q)) + '</td><td class="kanan tnum">' + f1(q.maks || q.bobot) + '</td>' +
            '<td class="tnum">' + (a ? f1(a.p) : '-') + '</td><td class="tnum">' + (a ? f1(a.d) + (a.d < 0.2 ? ' <span class="pill pill-warn">tinjau</span>' : '') : '-') + '</td>' +
            '<td class="aksi">' + (guru && U.rekaman && q.jenis !== 'ESAI' ? '<button class="btn btn-secondary btn-sm" data-kunci="' + esc(q.id) + '">Ubah kunci</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div></section>' : '');
    el.querySelectorAll('[data-kelas]').forEach(function (b) {
      b.onclick = function () {
        N.pilih[U.id] = b.getAttribute('data-kelas');
        try { history.replaceState(null, '', '#/nilai/' + encodeURIComponent(U.id) + '/kelas/' + encodeURIComponent(N.pilih[U.id] || 'semua')); } catch (e) { /* abaikan */ }
        renderNilai(R);
      };
    });
    var aksi = function (btn, nama, data, pesan) {
      btn.disabled = true; var lama = btn.innerHTML; btn.innerHTML = '<span class="putar"></span>Memproses…';
      return PN.panggil(nama, data, { timeout: 240000 }).then(function (r) {
        btn.disabled = false; btn.innerHTML = lama;
        if (!r.ok) { PN.toast(r.pesan, 'danger', 7000); return; }
        PN.toast(pesan(r.data), 'ok', 6000);
        PN.segarkanBoot(); detailNilai(U.id);
      });
    };
    if ($('nd-koreksi')) $('nd-koreksi').onclick = function () { aksi(this, 'koreksi', { id_ujian: U.id }, function (d) { return d.peserta + ' siswa dikoreksi' + (d.menunggu_esai ? ', ' + d.menunggu_esai + ' menunggu penilaian esai.' : '.'); }); };
    if ($('nd-verif')) $('nd-verif').onclick = function () {
      var b = this;
      PN.konfirmasi('Verifikasi nilai' + lbl + '?', '<p>Pastikan rekap dan kunci sudah benar. Setelah diverifikasi, nilai siap dipublikasikan kepada siswa.</p>', 'Verifikasi').then(function (ya) {
        if (ya) aksi(b, 'verifikasi', { id_ujian: U.id, rombel: rombel }, function (d) { return d.n + ' nilai diverifikasi' + (d.ujian_lengkap ? '. Analisis butir tersimpan.' : '.'); });
      });
    };
    if ($('nd-pub')) $('nd-pub').onclick = function () {
      var b = this;
      PN.konfirmasi('Publikasikan nilai' + lbl + '?', '<p>Siswa bisa melihat nilai di halaman nilai (bila diaktifkan). Masa sanggah mulai berjalan; Rekaman Jawaban dihapus setelah masa sanggah berakhir.</p>', 'Publikasikan').then(function (ya) {
        if (ya) aksi(b, 'publikasi', { id_ujian: U.id, rombel: rombel }, function (d) { return d.n + ' nilai dipublikasikan.'; });
      });
    };
    $('nd-excel').onclick = function () { unduhRekap(R, rows, rombel); };
    $('nd-cetak').onclick = function () { cetakNilaiKelas(R, rombel); };
    $('nd-erapor').onclick = function () { eksporERapor(R, rombel || ''); };
    el.querySelector('tbody').onclick = function (e) {
      if (e.target.closest('a,button')) return;
      var tr = e.target.closest('tr[data-p]'); if (!tr) return;
      var p = R.peserta.filter(function (x) { return x.id === tr.getAttribute('data-p'); })[0];
      if (p && bisaPeriksa(p)) location.hash = hrefKoreksi(U.id, p.rombel, p.id);
    };
    el.querySelectorAll('[data-kunci]').forEach(function (b) { b.onclick = function () { ubahKunci(R, R.soal.filter(function (q) { return q.id === b.getAttribute('data-kunci'); })[0]); }; });
  }

  function ringkasKunci(q) {
    var o = q.opsi || {}, k = q.kunci, H = 'ABCDEFGHIJ';
    var huruf = function (arr, id) { var i = (arr || []).map(function (x) { return x.id; }).indexOf(id); return i > -1 ? H[i] : '?'; };
    if (q.jenis === 'PG') return huruf(o.opsi, k);
    if (q.jenis === 'PGK') return (k || []).map(function (x) { return huruf(o.opsi, x); }).sort().join(', ');
    if (q.jenis === 'BS') return (o.pernyataan || []).map(function (p) { return (k || {})[p.id] || '?'; }).join(', ');
    if (q.jenis === 'JODOH') return (o.kiri || []).map(function (x, i) { return (i + 1) + '-' + huruf(o.kanan, (k || {})[x.id]); }).join(', ');
    if (q.jenis === 'ISIAN') return (k || []).join(' | ');
    return 'Rubrik (' + q.skor_maks + ')';
  }

  function ubahKunci(R, q) {
    var o = q.opsi || {}, k = JSON.parse(JSON.stringify(q.kunci)), H = 'ABCDEFGHIJ';
    var isi = function () {
      if (q.jenis === 'PG' || q.jenis === 'PGK') return '<div class="skor-pilih">' + (o.opsi || []).map(function (x, i) {
        var aktif = q.jenis === 'PG' ? k === x.id : (k || []).indexOf(x.id) > -1;
        return '<button type="button" class="' + (aktif ? 'aktif' : '') + '" data-o="' + esc(x.id) + '">' + H[i] + '</button>';
      }).join('') + '</div>';
      if (q.jenis === 'BS') return (o.pernyataan || []).map(function (p, i) { return '<p>(' + (i + 1) + ') <span class="skor-pilih" style="display:inline-flex"><button type="button" class="' + (k[p.id] === 'B' ? 'aktif' : '') + '" data-bs="' + esc(p.id) + '" data-v="B">B</button><button type="button" class="' + (k[p.id] === 'S' ? 'aktif' : '') + '" data-bs="' + esc(p.id) + '" data-v="S">S</button></span></p>'; }).join('');
      if (q.jenis === 'JODOH') return (o.kiri || []).map(function (x, i) { return '<p>(' + (i + 1) + ') → <select class="input" style="width:auto;display:inline-block" data-j="' + esc(x.id) + '">' + (o.kanan || []).map(function (y, j) { return '<option value="' + esc(y.id) + '"' + (k[x.id] === y.id ? ' selected' : '') + '>' + H[j] + '</option>'; }).join('') + '</select></p>'; }).join('');
      return '<label class="field"><span class="label">Jawaban diterima (pisahkan dengan |)</span><input class="input" data-isian value="' + esc((k || []).join(' | ')) + '"></label>';
    };
    PN.modal('<div class="modal-kepala"><h2>Ubah kunci soal ' + q.no + '</h2><p>Hanya mengubah snapshot paket ujian ini, bukan bank soal.</p></div><div class="modal-isi"><div class="isi-soal">' + API.bersihHtml(q.html || '') + '</div><div style="margin-top:14px" id="uk-isi">' + isi() + '</div></div>' +
      '<div class="modal-kaki"><button class="btn btn-secondary" data-batal>Batal</button><button class="btn btn-primary" data-ok>Simpan &amp; hitung ulang</button></div>', 'lebar');
    PN.muatGambar($('modal-isi'));
    $('modal-isi').onclick = function (e) {
      var b = e.target.closest('[data-o]');
      if (b) { var id = b.getAttribute('data-o'); if (q.jenis === 'PG') k = id; else { k = k || []; var i = k.indexOf(id); if (i > -1) k.splice(i, 1); else k.push(id); } $('uk-isi').innerHTML = isi(); return; }
      var bs = e.target.closest('[data-bs]');
      if (bs) { k[bs.getAttribute('data-bs')] = bs.getAttribute('data-v'); $('uk-isi').innerHTML = isi(); return; }
      if (e.target.closest('[data-batal]')) { PN.tutupModal(); return; }
      if (!e.target.closest('[data-ok]')) return;
      $('modal-isi').querySelectorAll('[data-j]').forEach(function (s) { k[s.getAttribute('data-j')] = s.value; });
      var inp = $('modal-isi').querySelector('[data-isian]'); if (inp) k = inp.value.split('|').map(function (x) { return x.trim(); }).filter(String);
      var ok = e.target.closest('[data-ok]'); ok.disabled = true; ok.innerHTML = '<span class="putar"></span>Menghitung ulang…';
      PN.panggil('koreksiUlang', { id_ujian: R.ujian.id, id_soal: q.id, kunci: k }, { timeout: 240000 }).then(function (r) {
        if (!r.ok) { ok.disabled = false; ok.textContent = 'Simpan & hitung ulang'; PN.toast(r.pesan, 'danger', 7000); return; }
        PN.tutupModal(); PN.toast('Kunci diubah. ' + r.data.berubah + ' nilai yang sudah diverifikasi ikut berubah (tercatat di LogAudit).', 'ok', 7000);
        detailNilai(R.ujian.id);
      });
    };
  }

  // =========================================================================
  // v1.2.7 Koreksi per siswa: data satu kelas dimuat SEKALI (soal + jawaban semua siswa), berpindah antarsiswa
  // tanpa menunggu server, skor bisa ditulis guru untuk semua jenis soal, simpan berjalan di latar.
  // =========================================================================
  var RESMI = ['Terverifikasi', 'Dipublikasi', 'Final'];
  function kosongJ(v) { return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length); }
  function b2(n) { return Math.round(n * 100) / 100; }
  function muatKelas(id, rb) {
    var k = id + '|' + rb, x = N.kelas[k];
    if (x && Date.now() - x.t < 120000) return Promise.resolve(x.d);
    return PN.panggil('koreksiKelas', { id_ujian: id, rombel: rb }, { timeout: 180000 }).then(function (r) {
      if (!r.ok) throw new Error(r.pesan);
      N.kelas[k] = { t: Date.now(), d: r.data };
      return r.data;
    });
  }
  function lupakanKelas(id) { Object.keys(N.kelas).forEach(function (k) { if (k.indexOf(id + '|') === 0) delete N.kelas[k]; }); }
  /** Poin yang berlaku: draf guru → skor guru tersimpan → skor otomatis. Esai berjawaban tanpa skor = null (belum dinilai). */
  function poinBerlaku(q, s, draf) {
    if (draf && draf.hasOwnProperty(q.id)) return draf[q.id] === 'oto' ? (s.oto[q.id] || 0) * q.maks : draf[q.id];
    if (s.m && s.m[q.id] !== undefined) return s.m[q.id];
    if (q.jenis === 'ESAI') return kosongJ(s.j[q.id]) ? 0 : null;
    return (s.oto[q.id] || 0) * q.maks;
  }
  function hitungSiswa(soal, s, draf) {
    var t = 0, m = 0, belum = 0;
    soal.forEach(function (q) { m += q.maks; var v = poinBerlaku(q, s, draf); if (v === null) belum++; else t += v; });
    return { skor: b2(t), maks: b2(m), nilai: m ? b2(t / m * 100) : 0, belum: belum };
  }
  function htmlJawaban(q, s) {
    var j = s.j[q.id], o = q.opsi || {}, k = q.kunci;
    var huruf = function (arr, id) { var i = (arr || []).map(function (x) { return x.id; }).indexOf(id); return i > -1 ? HURUF[i] : '?'; };
    var t = function (b) { return b ? ' <span class="jawaban-benar" title="benar">✓</span>' : ' <span class="jawaban-salah" title="salah">✗</span>'; };
    if (kosongJ(j)) return '<p class="jawaban-siswa"><b>Jawaban siswa:</b> <i class="muted">tidak dijawab</i></p>';
    if (q.jenis === 'ESAI') return '<p class="label" style="margin-top:12px">Jawaban siswa</p><div class="esai-jawaban">' + esc(j) + '</div>';
    var isi;
    if (q.jenis === 'PG') isi = huruf(o.opsi, j) + t(String(j) === String(k));
    else if (q.jenis === 'PGK') isi = (j || []).map(function (x) { return huruf(o.opsi, x) + t((k || []).indexOf(x) > -1); }).sort().join(', ');
    else if (q.jenis === 'BS') isi = (o.pernyataan || []).map(function (x, i) { return '(' + (i + 1) + ') ' + (j[x.id] || '–') + (j[x.id] ? t(j[x.id] === (k || {})[x.id]) : ''); }).join(' · ');
    else if (q.jenis === 'JODOH') isi = (o.kiri || []).map(function (x, i) { return (i + 1) + '→' + (j[x.id] ? huruf(o.kanan, j[x.id]) + t(j[x.id] === (k || {})[x.id]) : '·'); }).join(' · ');
    else isi = '<span class="teks-isian">' + esc(j) + '</span>' + t((s.oto[q.id] || 0) >= 1);
    return '<p class="jawaban-siswa"><b>Jawaban siswa:</b> ' + isi + '</p>';
  }
  function kartuSoal(q, s, draf, bisaUbah, pk) {
    var v = poinBerlaku(q, s, draf), esai = q.jenis === 'ESAI', oto = esai ? null : (s.oto[q.id] || 0);
    var manual = draf.hasOwnProperty(q.id) ? draf[q.id] !== 'oto' && !(s.m[q.id] === undefined && !esai && Math.abs(draf[q.id] - oto * q.maks) < 1e-9) : s.m[q.id] !== undefined;
    var kelas = v === null ? 'kuning' : v <= 0 ? 'merah' : v < q.maks - 1e-9 ? 'kuning' : '';
    var st = q.st && pk.stimulus && pk.stimulus[q.st];
    var cepat = esai && bisaUbah && q.skor_maks > 0 && q.skor_maks <= 10 && q.skor_maks === Math.round(q.skor_maks);
    var tombol = [];
    if (cepat) for (var n = 0; n <= q.skor_maks; n++) tombol.push('<button type="button" data-cepat="' + esc(q.id) + '" data-v="' + b2(n * q.bobot) + '" class="' + (v !== null && Math.abs(v - n * q.bobot) < 1e-9 ? 'aktif' : '') + '">' + n + '</button>');
    return '<article class="kartu-soal ' + kelas + '" data-q="' + esc(q.id) + '"><div class="kartu-soal-kepala"><b>Soal ' + q.no + '</b><span class="label-jenis">' + q.jenis + '</span><span class="muted kecil">maks ' + f1(q.maks) + ' poin</span>' +
      (v === null ? '<span class="pill pill-warn">Belum dinilai</span>' : manual ? '<span class="pill pill-info">Skor guru</span>' : '') + '</div>' +
      (st ? '<details class="stimulus-lipat"><summary>' + esc(st.judul || 'Stimulus') + '</summary><div class="isi-soal">' + API.bersihHtml(st.html) + '</div></details>' : '') +
      window.MSOAL.htmlSoal({ jenis: q.jenis, html: q.html, opsi: q.opsi, kunci: q.kunci, rubrik: q.rubrik, skor_maks: q.skor_maks }, { kunci: true }) + htmlJawaban(q, s) +
      '<div class="skor-baris">' +
      (esai ? '<span class="kecil muted">Esai dinilai guru' + (q.bobot !== 1 ? ' · skor rubrik maks ' + f1(q.skor_maks) + ' × bobot ' + f1(q.bobot) : '') + '</span>'
        : '<span class="kecil muted">Skor otomatis: <b>' + f1(b2(oto * q.maks)) + ' / ' + f1(q.maks) + '</b>' + (oto > 0 && oto < 1 ? ' (' + Math.round(oto * 100) + '%)' : '') + '</span>') +
      '<span class="spasi"></span>' +
      (bisaUbah ? (cepat ? '<div class="skor-pilih" title="Skor rubrik">' + tombol.join('') + '</div>' : '') +
        '<label class="label-skor">Skor <input class="input input-skor" type="number" inputmode="decimal" min="0" max="' + q.maks + '" step="any" data-skor="' + esc(q.id) + '" value="' + (v === null ? '' : b2(v)) + '" placeholder="–" aria-label="Skor soal ' + q.no + '"> / ' + f1(q.maks) + '</label>' +
        (cepat ? '' : '<button type="button" class="btn btn-secondary btn-sm" data-isi="' + esc(q.id) + '" data-v="' + q.maks + '">Penuh</button><button type="button" class="btn btn-secondary btn-sm" data-isi="' + esc(q.id) + '" data-v="0">Nol</button>') +
        (!esai && manual ? '<button type="button" class="btn btn-ghost btn-sm" data-oto="' + esc(q.id) + '" title="Kembalikan ke skor otomatis">' + ikon('refresh', 'ic-sm') + 'Otomatis</button>' : '')
        : '<b class="tnum">' + (v === null ? 'belum dinilai' : f1(b2(v)) + ' / ' + f1(q.maks)) + '</b>') +
      '</div></article>';
  }
  function tandaiPilihan(wadah, soal, s) {
    soal.forEach(function (q) {
      if (q.jenis !== 'PG' && q.jenis !== 'PGK') return;
      var art = wadah.querySelector('[data-q="' + q.id + '"]'), j = s.j[q.id]; if (!art || kosongJ(j)) return;
      (Array.isArray(j) ? j : [j]).forEach(function (id) { var li = art.querySelector('.opsi-tampil li[data-opsi="' + String(id).replace(/"/g, '') + '"]'); if (li) li.classList.add('pilihan-siswa'); });
    });
  }

  function halamanKoreksi(idUjian, rombel, pidAwal) {
    PN.judul('Koreksi Jawaban', 'Nilai & Koreksi');
    var E = { d: null, i: 0, draf: {}, salah: {}, antre: Promise.resolve(), menunggu: 0, gagal: 0 };
    var balik = '#/nilai/' + encodeURIComponent(idUjian) + '/kelas/' + encodeURIComponent(rombel);
    PN.konten().innerHTML = '<p><a class="btn btn-ghost btn-sm" href="' + balik + '">' + ikon('arrow-l', 'ic-sm') + 'Rekap kelas ' + esc(rombel) + '</a></p>' +
      '<div id="kr-isi"><div class="kartu-blok" style="padding:20px"><div class="kerangka-muat"></div><p class="muted kecil">Memuat jawaban kelas ' + esc(rombel) + '…</p></div></div>';
    var tombolKey = function (e) { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && $('kr-simpan')) { e.preventDefault(); simpan(true); } };
    document.addEventListener('keydown', tombolKey);
    PN.tinggalkan = function () { document.removeEventListener('keydown', tombolKey); };

    function siswa() { return E.d.siswa[E.i]; }
    function paket(s) { return E.d.paket[s.paket]; }
    function nav() { return E.d.siswa.filter(function (x) { return x.ada; }); }
    function adaDraf() { return Object.keys(E.draf).some(function (k) { return Object.keys(E.draf[k]).length; }); }
    function tandaBelum() { PN.belumSimpan(E.menunggu || adaDraf() ? 'Skor yang ditulis belum tersimpan.' : ''); }
    function tanda(x) {
      if (!x.ada) return ' — tidak mengerjakan';
      var h = hitungSiswa(paket(x).soal, x, E.draf[x.id]);
      return ' — ' + f1(h.nilai) + (h.belum ? ' · ' + h.belum + ' esai belum' : x.simpan === 'gagal' ? ' · gagal disimpan' : ' ✓');
    }
    function statusSimpan() {
      return E.menunggu ? '<span class="putar" style="width:14px;height:14px"></span> Menyimpan ' + E.menunggu + ' siswa…' : E.gagal ? '<span class="jawaban-salah">' + E.gagal + ' simpanan gagal</span>' : ikon('check-c', 'ic-sm') + ' Semua skor tersimpan';
    }
    function perbaruiKepala() {
      var s = siswa(), h = hitungSiswa(paket(s).soal, s, E.draf[s.id]);
      if ($('kr-nilai')) $('kr-nilai').textContent = f1(h.nilai);
      if ($('kr-nilai-b')) $('kr-nilai-b').textContent = f1(h.nilai);
      if ($('kr-skor')) $('kr-skor').textContent = f1(h.skor) + ' / ' + f1(h.maks) + ' poin' + (h.belum ? ' · ' + h.belum + ' esai belum dinilai' : '');
      if ($('kr-status')) $('kr-status').innerHTML = statusSimpan();
      var op = $('kr-pilih') && $('kr-pilih').options[E.i]; if (op) op.textContent = (E.i + 1) + '. ' + s.nama + tanda(s);
    }
    function render() {
      var d = E.d, s = siswa(), pk = paket(s), draf = E.draf[s.id] || {}, h = hitungSiswa(pk.soal, s, draf);
      var bisa = d.boleh_ubah && s.ditutup, daftar = nav(), urut = daftar.indexOf(s) + 1;
      var jmlEsai = pk.soal.filter(function (q) { return q.jenis === 'ESAI'; }).length;
      var tampil = N.hanyaEsai && jmlEsai ? pk.soal.filter(function (q) { return q.jenis === 'ESAI'; }) : pk.soal;
      var dijawab = pk.soal.filter(function (q) { return !kosongJ(s.j[q.id]); }).length;
      $('kr-isi').innerHTML = '<div class="koreksi-kepala">' +
        '<div class="koreksi-siswa"><select class="input" id="kr-pilih" aria-label="Pilih siswa">' + d.siswa.map(function (x, k) { return '<option value="' + k + '"' + (k === E.i ? ' selected' : '') + (x.ada ? '' : ' disabled') + '>' + (k + 1) + '. ' + esc(x.nama) + esc(tanda(x)) + '</option>'; }).join('') + '</select>' +
        '<p class="kecil muted">' + esc(rombel) + ' · NIS ' + esc(s.nis || '-') + ' · siswa ' + urut + ' dari ' + daftar.length + ' · terjawab ' + dijawab + '/' + pk.soal.length + (s.kode ? ' · kode bukti ' + esc(s.kode) : '') +
        (s.keluar >= 3 ? ' · <span class="jawaban-salah">' + s.keluar + '× keluar halaman</span>' : '') + (RESMI.indexOf(s.status) > -1 ? ' · ' + pillNilai(s.status) : '') + '</p></div>' +
        '<div class="koreksi-nilai"><small>Nilai</small><b id="kr-nilai" class="tnum">' + f1(h.nilai) + '</b><small id="kr-skor">' + f1(h.skor) + ' / ' + f1(h.maks) + ' poin' + (h.belum ? ' · ' + h.belum + ' esai belum dinilai' : '') + '</small></div>' +
        '<div class="koreksi-aksi">' + (jmlEsai ? '<label class="sakelar kecil"><input type="checkbox" id="kr-esai"' + (N.hanyaEsai ? ' checked' : '') + '><i></i><span>Hanya esai (' + jmlEsai + ')</span></label>' : '') +
        '<button class="btn btn-secondary btn-sm" id="kr-prev"' + (urut > 1 ? '' : ' disabled') + '>' + ikon('arrow-l', 'ic-sm') + 'Sebelumnya</button>' +
        '<button class="btn btn-secondary btn-sm" id="kr-next"' + (urut < daftar.length ? '' : ' disabled') + '>Berikutnya' + ikon('chev-r', 'ic-sm') + '</button>' +
        (bisa ? '<button class="btn btn-primary btn-sm" id="kr-simpan" title="Ctrl+Enter">' + ikon('check-c', 'ic-sm') + (urut < daftar.length ? 'Simpan &amp; lanjut' : 'Simpan') + '</button>' : '') + '</div></div>' +
        (!d.boleh_ubah ? '<div class="alert alert-info">' + ikon('eye') + '<span>' + (d.rekaman ? 'Lihat saja: hanya guru pengampu mapel ini yang bisa menulis skor.' : 'Rekaman jawaban sudah dihapus (masa sanggah berakhir).') + '</span></div>'
          : !s.ditutup ? '<div class="alert alert-warn">' + ikon('clock') + '<span>Sesi siswa ini belum ditutup. Skor bisa ditulis setelah sesi selesai.</span></div>'
          : RESMI.indexOf(s.status) > -1 ? '<div class="alert alert-warn">' + ikon('alert') + '<span>Nilai siswa ini sudah ' + esc(s.status.toLowerCase()) + '. Skor yang diubah tetap disimpan dan tercatat di LogAudit.</span></div>' : '') +
        '<div id="kr-soal">' + tampil.map(function (q) { return kartuSoal(q, s, draf, bisa, pk); }).join('') + '</div>' +
        '<div class="bilah-bawah"><span class="kecil"><b>Nilai <span id="kr-nilai-b" class="tnum">' + f1(h.nilai) + '</span></b> · <span class="muted" id="kr-status">' + statusSimpan() + '</span></span><span class="spasi"></span>' +
        '<button class="btn btn-secondary" id="kr-prev2"' + (urut > 1 ? '' : ' disabled') + '>' + ikon('arrow-l', 'ic-sm') + 'Sebelumnya</button>' +
        (bisa ? '<button class="btn btn-primary" id="kr-simpan2">' + ikon('check-c', 'ic-sm') + (urut < daftar.length ? 'Simpan &amp; lanjut' : 'Simpan') + '</button>'
          : '<button class="btn btn-secondary" id="kr-next2"' + (urut < daftar.length ? '' : ' disabled') + '>Berikutnya' + ikon('chev-r', 'ic-sm') + '</button>') + '</div>';
      var w = $('kr-soal');
      PN.muatGambar(w); tandaiPilihan(w, tampil, s);
      $('kr-pilih').onchange = function () { pindahKe(Number(this.value)); };
      if ($('kr-esai')) $('kr-esai').onchange = function () { N.hanyaEsai = this.checked; render(); };
      ['kr-prev', 'kr-prev2'].forEach(function (k) { if ($(k)) $(k).onclick = function () { pindah(-1); }; });
      ['kr-next', 'kr-next2'].forEach(function (k) { if ($(k)) $(k).onclick = function () { pindah(1); }; });
      ['kr-simpan', 'kr-simpan2'].forEach(function (k) { if ($(k)) $(k).onclick = function () { simpan(true); }; });
      w.oninput = function (e) {
        var inp = e.target.closest('[data-skor]'); if (!inp) return;
        setel(inp.getAttribute('data-skor'), inp.value, inp);
      };
      w.onclick = function (e) {
        var b = e.target.closest('[data-isi],[data-cepat]');
        if (b) { var qid = b.getAttribute('data-isi') || b.getAttribute('data-cepat'); setel(qid, b.getAttribute('data-v')); gantiKartu(qid); return; }
        var o = e.target.closest('[data-oto]');
        if (o) { var id = o.getAttribute('data-oto'); (E.draf[s.id] = E.draf[s.id] || {})[id] = 'oto'; delete E.salah[s.id + '|' + id]; gantiKartu(id); perbaruiKepala(); tandaBelum(); }
      };
    }
    /** Catat skor yang ditulis guru (validasi 0–poin maks); tampilan kartu diperbarui tanpa kehilangan fokus. */
    function setel(qid, nilai, inp) {
      var s = siswa(), q = paket(s).soal.filter(function (x) { return x.id === qid; })[0]; if (!q) return;
      var kunci = s.id + '|' + qid, draf = E.draf[s.id] = E.draf[s.id] || {};
      var str = String(nilai).replace(',', '.').trim(), v = Number(str);
      if (str === '') {
        delete E.salah[kunci];
        if (q.jenis === 'ESAI') delete draf[qid]; else draf[qid] = 'oto';
      } else if (isNaN(v) || v < 0 || v > q.maks + 1e-9) {
        E.salah[kunci] = true;
      } else {
        delete E.salah[kunci];
        draf[qid] = b2(v);
      }
      if (inp) {
        inp.classList.toggle('salah', !!E.salah[kunci]);
        var art = inp.closest('.kartu-soal'), pv = poinBerlaku(q, s, draf);
        if (art) { art.classList.toggle('merah', pv !== null && pv <= 0); art.classList.toggle('kuning', pv === null || (pv > 0 && pv < q.maks - 1e-9)); }
        art && art.querySelectorAll('[data-cepat]').forEach(function (b) { b.classList.toggle('aktif', pv !== null && Math.abs(Number(b.getAttribute('data-v')) - pv) < 1e-9); });
      }
      perbaruiKepala(); tandaBelum();
    }
    function gantiKartu(qid) {
      var s = siswa(), pk = paket(s), q = pk.soal.filter(function (x) { return x.id === qid; })[0], art = $('kr-soal').querySelector('[data-q="' + qid + '"]');
      if (!q || !art) return;
      var t = document.createElement('div'); t.innerHTML = kartuSoal(q, s, E.draf[s.id] || {}, E.d.boleh_ubah && s.ditutup, pk);
      var baru = t.firstChild; art.parentNode.replaceChild(baru, art);
      PN.muatGambar(baru); tandaiPilihan($('kr-soal'), [q], s);
    }
    function perubahan(s) {
      var draf = E.draf[s.id] || {}, out = [];
      paket(s).soal.forEach(function (q) {
        if (!draf.hasOwnProperty(q.id)) return;
        var v = draf[q.id], m = s.m[q.id];
        if (v === 'oto') { if (m !== undefined) out.push({ id_soal: q.id, poin: null }); return; }
        if (m !== undefined && Math.abs(m - v) < 1e-9) return;
        if (m === undefined && q.jenis !== 'ESAI' && Math.abs((s.oto[q.id] || 0) * q.maks - v) < 1e-9) return;   // sama dengan skor otomatis
        out.push({ id_soal: q.id, poin: v });
      });
      return out;
    }
    function perbaruiRekap(s, h) {
      var R = N.rekap[idUjian]; if (!R) return;
      var p = R.peserta.filter(function (x) { return x.id === s.id; })[0]; if (!p) return;
      p.nilai = h.nilai; p.skor = h.skor; p.maks = h.maks; p.status = h.status; p.esai_pending = h.esai_pending;
    }
    function simpan(lanjut) {
      var s = siswa();
      if (Object.keys(E.salah).some(function (k) { return k.indexOf(s.id + '|') === 0; })) { PN.toast('Periksa skor yang ditandai merah: harus antara 0 dan poin maksimal soal.', 'warn', 6000); return; }
      var ubah = perubahan(s), draf = E.draf[s.id];
      delete E.draf[s.id];
      if (ubah.length) {
        var cadangan = JSON.parse(JSON.stringify(s.m || {}));
        ubah.forEach(function (u) { if (u.poin === null) delete s.m[u.id_soal]; else s.m[u.id_soal] = u.poin; });
        var h = hitungSiswa(paket(s).soal, s, null);
        s.nilai = h.nilai; s.status = h.belum ? 'Menunggu esai' : RESMI.indexOf(s.status) > -1 ? s.status : 'Dikoreksi'; s.simpan = 'proses';
        E.menunggu++;
        E.antre = E.antre.then(function () { return PN.panggil('simpanSkorSiswa', { id_ujian: idUjian, id_peserta: s.id, skor: ubah }, { timeout: 120000 }); }).then(function (r) {
          E.menunggu--;
          if (!r.ok) {
            s.m = cadangan; s.simpan = 'gagal'; E.gagal++;
            if (!E.draf[s.id]) E.draf[s.id] = draf;
            PN.toast('Skor ' + s.nama + ' gagal disimpan: ' + r.pesan + ' Buka siswa itu lalu simpan lagi.', 'danger', 10000);
          } else {
            if (s.simpan === 'gagal') E.gagal = Math.max(0, E.gagal - 1);
            s.m = r.data.m; s.nilai = r.data.nilai; s.status = r.data.status; s.simpan = 'ok';
            perbaruiRekap(s, r.data); PN.segarkanBoot && PN.segarkanBoot();
          }
          if (siswa() === s && !E.draf[s.id]) render(); else perbaruiKepala();
          tandaBelum();
        });
      }
      tandaBelum();
      if (lanjut && nav().indexOf(s) < nav().length - 1) pindah(1);
      else { render(); if (lanjut) PN.toast('Itu siswa terakhir di kelas ' + rombel + '.' + (ubah.length ? ' Skor sedang disimpan.' : ''), 'ok', 5000); }
    }
    function pindahKe(k) {
      E.i = k;
      try { history.replaceState(null, '', hrefKoreksi(idUjian, rombel, siswa().id)); } catch (e) { /* abaikan */ }
      render(); window.scrollTo(0, 0);
    }
    function pindah(arah) {
      var daftar = nav(), i = daftar.indexOf(siswa()) + arah;
      if (i < 0 || i >= daftar.length) return;
      pindahKe(E.d.siswa.indexOf(daftar[i]));
    }
    muatKelas(idUjian, rombel).then(function (d) {
      if (!$('kr-isi')) return;
      E.d = d;
      if (!nav().length) { $('kr-isi').innerHTML = '<section class="kartu-blok"><div class="kosong-isi">' + ikon('users') + '<p><b>Belum ada jawaban siswa di kelas ' + esc(rombel) + '.</b></p></div></section>'; return; }
      if (JSON.stringify(d.paket).indexOf('katex') > -1 && API.katexCss) API.katexCss();
      var k = d.siswa.map(function (x) { return x.id; }).indexOf(pidAwal);
      if (k < 0 || !d.siswa[k].ada) {
        var perlu = nav().filter(function (x) { return hitungSiswa(paket(x).soal, x, null).belum; })[0];
        k = d.siswa.indexOf(perlu || nav()[0]);
      }
      E.i = k; render();
    }, function (e) { if ($('kr-isi')) $('kr-isi').innerHTML = '<div class="alert alert-danger">' + ikon('alert') + '<span>' + esc(e.message) + '</span></div>'; });
  }

  // =========================================================================
  // W-30 Koreksi esai per soal dengan rubrik — v1.2.7: per kelas, skor juga bisa ditulis langsung
  // =========================================================================
  function halamanEsai(idUjian, idSoal, rombel) {
    PN.judul('Koreksi Esai', 'Nilai & Koreksi');
    var E = { hal: 0, i: 0, data: null, tampilNama: false, skor: {} };
    PN.konten().innerHTML = '<p><a class="btn btn-ghost btn-sm" href="#/nilai/' + encodeURIComponent(idUjian) + (rombel ? '/kelas/' + encodeURIComponent(rombel) : '') + '">' + ikon('arrow-l', 'ic-sm') + 'Kembali ke rekap' + (rombel ? ' kelas ' + esc(rombel) : '') + '</a></p><div id="es-isi"><div class="kerangka-muat"></div></div>';
    function muatHal(h, segarkan) {
      return PN.panggil('ambilJawabanEsai', { id_ujian: idUjian, id_soal: idSoal, halaman: h, segarkan: !!segarkan, rombel: rombel }, { timeout: 180000 }).then(function (r) {
        if (!r.ok) throw new Error(r.pesan);
        E.data = r.data; E.hal = r.data.halaman;
        if (JSON.stringify(r.data.soal).indexOf('katex') > -1 && API.katexCss) API.katexCss();
        return E.data;
      });
    }
    function totalDari(n) { return n.langsung !== null && n.langsung !== undefined ? n.langsung : n.kriteria.reduce(function (s, x) { return s + (Number(x) || 0); }, 0); }
    function render() {
      var d = E.data, el = $('es-isi');
      if (!d.total) { el.innerHTML = '<section class="kartu-blok"><div class="kosong-isi"><p><b>Tidak ada jawaban untuk soal ini' + (rombel ? ' di kelas ' + esc(rombel) : '') + '.</b></p></div></section>'; return; }
      var a = d.jawaban[E.i], rub = d.soal.rubrik || [], maks = Number(d.soal.skor_maks) || 0;
      var nilai = E.skor[a.id_peserta] || (a.nilai ? { kriteria: a.nilai.kriteria.length ? a.nilai.kriteria.slice() : rub.map(function () { return null; }), catatan: a.nilai.catatan, langsung: a.nilai.kriteria.length ? null : a.nilai.skor }
        : { kriteria: rub.map(function () { return null; }), catatan: '', langsung: null });
      E.skor[a.id_peserta] = nilai;
      var urut = E.hal * 20 + E.i + 1, total = totalDari(nilai);
      el.innerHTML = '<section class="kartu-blok" style="padding:16px 20px"><div class="baris-aksi"><b>Jawaban ' + urut + ' dari ' + d.total + (rombel ? ' · kelas ' + esc(rombel) : '') + '</b><span class="muted kecil">· ' + d.dinilai + ' dari ' + d.total + ' sudah dinilai</span>' +
        '<div class="batang-progres" style="flex:1;min-width:120px"><i style="width:' + Math.round(d.dinilai / d.total * 100) + '%"></i></div>' +
        '<label class="sakelar"><input type="checkbox" id="es-nama"' + (E.tampilNama ? ' checked' : '') + '><i></i><span class="kecil">Tampilkan nama</span></label></div></section>' +
        '<div class="esai-badan"><div><section class="kartu-blok" style="padding:18px 20px"><p class="label">Soal</p><div class="isi-soal">' + API.bersihHtml(d.soal.html) + '</div></section>' +
        '<p class="label">Jawaban ' + (E.tampilNama ? '<b>' + esc(a.nama) + '</b> · ' + esc(a.rombel) : '<span class="muted">(nama disembunyikan)</span>') + '</p>' +
        '<div class="esai-jawaban">' + esc(a.teks) + '</div></div>' +
        '<aside class="kartu-blok" style="padding:16px 18px;position:sticky;top:90px"><p class="label">Jawaban acuan</p><p class="kecil" style="white-space:pre-wrap">' + esc(d.soal.acuan || '-') + '</p>' +
        rub.map(function (r, k) {
          var mk = Number(r.skor) || 0, pilih = nilai.langsung === null ? nilai.kriteria[k] : null;
          var tombol = []; for (var s = 0; s <= mk; s++) tombol.push('<button type="button" class="' + (pilih === s ? 'aktif' : '') + '" data-kr="' + k + '" data-s="' + s + '">' + s + '</button>');
          return '<div class="kriteria"><p>' + esc(r.kriteria) + ' <span class="muted">(maks ' + mk + ')</span></p><div class="skor-pilih">' + tombol.join('') + '</div></div>';
        }).join('') +
        '<label class="field" style="margin-top:12px"><span class="label">' + (rub.length ? 'Atau tulis skornya langsung' : 'Skor') + ' (0–' + maks + ')</span><input class="input input-skor" style="width:120px" type="number" inputmode="decimal" min="0" max="' + maks + '" step="any" id="es-skor" value="' + (nilai.langsung !== null ? nilai.langsung : '') + '" placeholder="–"></label>' +
        '<label class="field" style="margin-top:12px"><span class="label">Catatan (opsional)</span><textarea class="input" id="es-catatan" rows="2">' + esc(nilai.catatan || '') + '</textarea></label>' +
        '<p class="nilai-besar" id="es-total">Skor ' + f1(total) + ' / ' + maks + '</p>' +
        '<div class="baris-aksi"><button class="btn btn-secondary" id="es-prev"' + (urut > 1 ? '' : ' disabled') + '>Sebelumnya</button><span class="spasi"></span><button class="btn btn-primary" id="es-simpan">Simpan &amp; lanjut</button></div></aside></div>';
      PN.muatGambar(el);
      $('es-nama').onchange = function () { E.tampilNama = this.checked; render(); };
      el.querySelectorAll('[data-kr]').forEach(function (b) { b.onclick = function () { nilai.kriteria[Number(b.getAttribute('data-kr'))] = Number(b.getAttribute('data-s')); nilai.langsung = null; nilai.catatan = $('es-catatan').value; render(); }; });
      $('es-skor').oninput = function () {
        var str = this.value.replace(',', '.').trim(), v = Number(str);
        var sah = str !== '' && !isNaN(v) && v >= 0 && v <= maks + 1e-9;
        this.classList.toggle('salah', str !== '' && !sah);
        if (sah) { nilai.langsung = Math.round(v * 100) / 100; el.querySelectorAll('[data-kr].aktif').forEach(function (b) { b.classList.remove('aktif'); }); }
        else if (str === '') nilai.langsung = null;
        $('es-total').textContent = 'Skor ' + f1(totalDari(nilai)) + ' / ' + maks;
      };
      $('es-prev').onclick = function () { nilai.catatan = $('es-catatan').value; pindah(-1); };
      $('es-simpan').onclick = function () {
        nilai.catatan = $('es-catatan').value;
        if ($('es-skor').classList.contains('salah')) { PN.toast('Skor harus antara 0 dan ' + maks + '.', 'warn'); return; }
        if (nilai.langsung === null && (!rub.length || nilai.kriteria.some(function (x) { return x === null || x === undefined; }))) { PN.toast(rub.length ? 'Pilih skor untuk setiap kriteria, atau tulis skornya langsung.' : 'Tulis skornya.', 'warn'); return; }
        var sudahAda = !!a.nilai, t = totalDari(nilai), langsung = nilai.langsung;
        a.nilai = { kriteria: langsung !== null ? [] : nilai.kriteria.slice(), skor: t, catatan: nilai.catatan };
        if (!sudahAda) d.dinilai++;
        lupakanKelas(idUjian);
        var kirim = langsung !== null ? { id_peserta: a.id_peserta, skor: langsung, kriteria: [], catatan: nilai.catatan } : { id_peserta: a.id_peserta, kriteria: nilai.kriteria, catatan: nilai.catatan };
        // simpan di latar belakang (optimistic); bila ditolak, tampilkan pesan dan kembalikan
        PN.panggil('simpanNilaiEsai', { id_ujian: idUjian, id_soal: idSoal, nilai: [kirim] }, { timeout: 120000 }).then(function (r) {
          if (!r.ok) { if (!sudahAda) { a.nilai = null; d.dinilai--; } PN.toast('Nilai ' + (E.tampilNama ? a.nama : 'jawaban ' + urut) + ' gagal disimpan: ' + r.pesan, 'danger', 8000); return; }
          if (r.data.koreksi) PN.toast('Semua esai sudah dinilai. Nilai akhir sudah dihitung ulang.', 'ok', 7000);
        });
        pindah(1);
      };
    }
    function pindah(arah) {
      var d = E.data, idx = E.i + arah;
      if (idx >= 0 && idx < d.jawaban.length) { E.i = idx; render(); window.scrollTo(0, 0); return; }
      var h = E.hal + arah;
      if (h < 0) return;
      if (h >= d.jumlah_halaman) { PN.toast('Itu jawaban terakhir. ' + d.dinilai + ' dari ' + d.total + ' sudah dinilai.', d.dinilai >= d.total ? 'ok' : 'warn'); return; }
      $('es-isi').innerHTML = '<div class="kerangka-muat"></div>';
      muatHal(h).then(function () { E.i = arah > 0 ? 0 : E.data.jawaban.length - 1; render(); }, function (e) { $('es-isi').innerHTML = '<div class="alert alert-danger">' + esc(e.message) + '</div>'; });
    }
    muatHal(0).then(function () {
      var d = E.data, k = d.jawaban.map(function (a) { return !a.nilai; }).indexOf(true);
      E.i = k > -1 ? k : 0; render();
    }, function (e) { $('es-isi').innerHTML = '<div class="alert alert-danger">' + esc(e.message) + '</div>'; });
  }
  // =========================================================================
  // Unduhan Excel: rekap & e-Rapor (F-29, F-30)
  // =========================================================================
  function unduhRekap(R, rows, rombel) {
    var U = R.ujian;
    rows = rows.slice().sort(function (a, b) { return urutRombel(a.rombel, b.rombel) || urutNama(a, b); });
    API.muatSkrip('./js/xlsx.js').then(function () {
      var soal = R.soal;
      // v1.2.7: kolom per soal berisi poin (bukan pecahan), judulnya memuat poin maksimal
      var data = [['No', 'NIS', 'NISN', 'Nama', 'Rombel', 'Kehadiran', 'Terjawab', 'Skor', 'Skor maks', 'Nilai', 'Remedial', 'Nilai akhir', 'Tuntas', 'Status', 'Kode bukti'].concat(soal.map(function (q) { return 'S' + q.no + ' (' + (q.maks || q.bobot) + ')'; }))]
        .concat(rows.map(function (p, i) {
          var a = nilaiAkhir(p, R.aturan_remedial, U.batas_tuntas);
          return [i + 1, p.nis, p.nisn, p.nama, p.rombel, p.kehadiran || '', p.jumlah ? p.dijawab + '/' + p.jumlah : '', p.skor === null ? '' : p.skor, p.maks || '', p.nilai === null ? '' : p.nilai, p.remedial === null ? '' : p.remedial,
            a === null ? '' : a, a === null ? '' : (a >= U.batas_tuntas ? 'Ya' : 'Tidak'), p.status, p.kode].concat(soal.map(function (q) { return p.per && p.per[q.id] !== undefined && p.per[q.id] !== null ? Math.round(p.per[q.id] * (q.maks || q.bobot || 1) * 100) / 100 : ''; }));
        }));
      var analisis = [['No soal', 'Jenis', 'Bobot', 'Poin maks', 'Tingkat kesukaran (p)', 'Daya pembeda (D)', 'Kategori']].concat(soal.map(function (q) { var a = R.analisis[q.id] || {}; return [q.no, q.jenis, q.bobot, q.maks || q.bobot, a.p === undefined ? '' : a.p, a.d === undefined ? '' : a.d, a.kategori || '']; }));
      var perRombel = [['Rombel', 'Dinilai', 'Rata-rata', 'Terendah', 'Tertinggi', 'Tuntas', '% Tuntas']];
      rows.map(function (p) { return p.rombel; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort().forEach(function (rb) {
        var s = statistik(rows.filter(function (p) { return p.rombel === rb; }), U.batas_tuntas, R.aturan_remedial);
        perRombel.push([rb, s.n, s.n ? Math.round(s.rata * 100) / 100 : '', s.n ? s.min : '', s.n ? s.maks : '', s.n ? s.tuntas : '', s.n ? Math.round(s.tuntas / s.n * 100) : '']);
      });
      return XLSX.tulis([{ nama: 'Rekap Nilai', baris: data, lebar: [5, 10, 13, 32, 10, 12, 9, 8, 9, 8, 9, 10, 8, 14, 10] }, { nama: 'Per Rombel', baris: perRombel }, { nama: 'Analisis Butir', baris: analisis, lebar: [8, 8, 8, 20, 18, 26] }]);
    }).then(function (b) { API.unduh(b, 'Rekap_' + U.nama.replace(/[^\w]+/g, '_') + (rombel ? '_' + rombel.replace(/[^\w]+/g, '_') : '') + '.xlsx'); });
  }

  function eksporERapor(R, rombelAwal) {
    var U = R.ujian;
    var profil = []; try { profil = JSON.parse(R.profil_erapor || '[]'); } catch (e) { profil = []; }
    if (!Array.isArray(profil) || !profil.length) profil = window.MADMIN ? window.MADMIN.PROFIL_BAWAAN : [{ s: 'no', j: 'No' }, { s: 'nisn', j: 'NISN' }, { s: 'nama', j: 'Nama Peserta Didik' }, { s: 'nilai', j: 'Nilai' }];
    var rombel = R.peserta.map(function (p) { return p.rombel; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).sort();
    PN.modal('<div class="modal-kepala"><h2>Ekspor nilai untuk e-Rapor</h2><p>Satu file Excel per rombel dan mapel, disusun menurut profil ekspor di Pengaturan.</p></div><div class="modal-isi">' +
      '<label class="field"><span class="label">Rombel</span><select class="input" id="er-rombel">' + rombel.map(function (r) { return '<option' + (rombelAwal === r ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select></label><div id="er-cek"></div></div>' +
      '<div class="modal-kaki"><button class="btn btn-secondary" data-batal>Batal</button><button class="btn btn-primary" data-ok>' + ikon('download', 'ic-sm') + 'Unduh</button></div>', 'lebar');
    function cek() {
      var rb = $('er-rombel').value, rows = R.peserta.filter(function (p) { return p.rombel === rb; });
      var tanpaNisn = rows.filter(function (p) { return !p.nisn; }), tanpaNilai = rows.filter(function (p) { return p.nilai === null; });
      $('er-cek').innerHTML = (tanpaNisn.length ? '<div class="alert alert-warn">' + ikon('alert') + '<span>' + tanpaNisn.length + ' siswa tanpa NISN: ' + esc(tanpaNisn.map(function (p) { return p.nama; }).join(', ')) + '. Lengkapi di menu Peserta agar e-Rapor mengenalinya.</span></div>' : '') +
        (tanpaNilai.length ? '<div class="alert alert-warn" style="margin-top:8px">' + ikon('alert') + '<span>' + tanpaNilai.length + ' siswa tanpa nilai (tidak hadir/belum susulan): ' + esc(tanpaNilai.map(function (p) { return p.nama; }).slice(0, 12).join(', ')) + (tanpaNilai.length > 12 ? ', …' : '') + '.</span></div>' : '') +
        (!tanpaNisn.length && !tanpaNilai.length ? '<div class="alert alert-ok">' + ikon('check-c') + '<span>' + rows.length + ' siswa lengkap NISN dan nilainya.</span></div>' : '') +
        (rows.some(function (p) { return p.nilai !== null && ['Terverifikasi', 'Dipublikasi', 'Final'].indexOf(p.status) < 0; }) ? '<p class="kecil muted">Catatan: sebagian nilai belum diverifikasi.</p>' : '');
    }
    cek(); $('er-rombel').onchange = cek;
    $('modal-isi').onclick = function (e) {
      if (e.target.closest('[data-batal]')) { PN.tutupModal(); return; }
      if (!e.target.closest('[data-ok]')) return;
      var rb = $('er-rombel').value;
      var rows = R.peserta.filter(function (p) { return p.rombel === rb; }).sort(function (a, b) { return a.nama.localeCompare(b.nama); });
      var nilaiDari = function (p, s, i) {
        var a = nilaiAkhir(p, R.aturan_remedial, U.batas_tuntas);
        return { no: i + 1, nisn: p.nisn, nis: p.nis, nama: p.nama, rombel: p.rombel, nilai: a === null ? '' : Math.round(a), nilai_asli: p.nilai === null ? '' : p.nilai,
          nilai_remedial: p.remedial === null ? '' : p.remedial, mapel: U.mapel, kosong: '' }[s];
      };
      API.muatSkrip('./js/xlsx.js').then(function () {
        return XLSX.tulis([{ nama: rb, baris: [profil.map(function (k) { return k.j; })].concat(rows.map(function (p, i) { return profil.map(function (k) { return nilaiDari(p, k.s, i); }); })) }]);
      }).then(function (b) { API.unduh(b, 'eRapor_' + U.mapel.replace(/[^\w]+/g, '_') + '_' + rb.replace(/[^\w]+/g, '_') + '.xlsx'); PN.tutupModal(); });
    };
  }

  // =========================================================================
  // W-18 Laporan & analisis
  // =========================================================================
  function halamanLaporan(bagian) {
    if (bagian[0]) return laporanUjian(bagian[0]);
    PN.judul('Laporan');
    PN.konten().innerHTML = PN.bannerMode() + (PN.P.peran === 'kepsek' ? '<p><span class="pill pill-warn">' + ikon('eye') + 'Mode lihat saja</span></p>' : '') +
      '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Rekap nilai &amp; ketuntasan per ujian</h2><p>Rata-rata dan persentase tuntas per rombel. Buka ujian untuk grafik, analisis butir, dan hasil per siswa.</p></div></div><div id="lp-daftar"><div style="padding:20px"><div class="kerangka-muat"></div></div></div></section>';
    PN.panggil('rekapSekolah', {}, { timeout: 120000 }).then(function (r) {
      var el = $('lp-daftar'); if (!el) return;
      if (!r.ok) { el.innerHTML = '<div class="kosong-isi"><p>' + esc(r.pesan) + '</p></div>'; return; }
      el.innerHTML = tabelRekapSekolah(r.data.ujian);
    });
  }

  function tabelRekapSekolah(ujian) {
    var ada = ujian.filter(function (u) { return u.rombel.length; });
    if (!ada.length) return '<div class="kosong-isi">' + ikon('chart') + '<p><b>Belum ada nilai.</b></p></div>';
    return '<div class="tabel-gulir"><table class="tabel tabel-ringkas"><thead><tr><th>Ujian</th><th>Mapel</th><th>Rombel</th><th class="kanan">Dinilai</th><th class="kanan">Rata-rata</th><th class="kanan">Tuntas</th><th></th></tr></thead><tbody>' +
      ada.map(function (u) {
        return u.rombel.map(function (rb, i) {
          var pct = Math.round(rb.tuntas / rb.n * 100);
          return '<tr>' + (i ? '<td></td><td></td>' : '<td><b>' + esc(u.nama) + '</b><span class="sub">' + esc(u.jenis) + ' · ' + PN.tanggal(u.tanggal) + ' · ' + esc(u.status) + '</span></td><td>' + esc(u.mapel) + '<span class="sub">KKTP ' + u.batas_tuntas + '</span></td>') +
            '<td>' + esc(rb.rombel) + '</td><td class="kanan tnum">' + rb.n + '</td><td class="kanan tnum"><b>' + f1(rb.rata) + '</b></td>' +
            '<td class="kanan tnum"><span class="' + (pct >= 75 ? 'nilai-tuntas' : 'nilai-remed') + '">' + pct + '%</span></td>' +
            '<td class="aksi">' + (i ? '' : '<a class="btn btn-secondary btn-sm" href="#/laporan/' + encodeURIComponent(u.id) + '">Buka</a>') + '</td></tr>';
        }).join('');
      }).join('') + '</tbody></table></div>';
  }

  function svgHistogram(nilai) {
    var kel = []; for (var i = 0; i < 10; i++) kel.push(0);
    nilai.forEach(function (v) { kel[Math.min(9, Math.floor(v / 10))]++; });
    var maks = Math.max.apply(null, kel.concat([1])), W = 540, H = 230, kiri = 34, bawah = 30, atas = 16, lebar = (W - kiri - 10) / 10, bw = Math.min(24, lebar - 10);
    var y = function (n) { return atas + (H - atas - bawah) * (1 - n / maks); };
    var grid = [0, 0.5, 1].map(function (t) { var n = Math.round(maks * t); return '<line x1="' + kiri + '" x2="' + W + '" y1="' + y(n) + '" y2="' + y(n) + '" stroke="#E2E8F0"/><text x="' + (kiri - 6) + '" y="' + (y(n) + 4) + '" text-anchor="end">' + n + '</text>'; }).join('');
    var batang = kel.map(function (n, i) {
      var x = kiri + i * lebar + (lebar - bw) / 2, h = H - bawah - y(n);
      var path = n ? 'M' + x + ',' + (H - bawah) + 'V' + (y(n) + 4) + 'q0,-4 4,-4h' + (bw - 8) + 'q4,0 4,4V' + (H - bawah) + 'z' : '';
      return '<g><title>Nilai ' + (i * 10) + '–' + (i === 9 ? 100 : i * 10 + 9) + ': ' + n + ' siswa</title>' + (path ? '<path d="' + path + '" fill="' + WARNA[0] + '"/>' : '') +
        '<rect x="' + (kiri + i * lebar) + '" y="' + atas + '" width="' + lebar + '" height="' + (H - atas - bawah) + '" fill="transparent"/>' +
        (n ? '<text class="label-nilai" x="' + (x + bw / 2) + '" y="' + (y(n) - 4) + '" text-anchor="middle">' + n + '</text>' : '') +
        '<text x="' + (x + bw / 2) + '" y="' + (H - bawah + 16) + '" text-anchor="middle">' + (i * 10) + '</text></g>';
    }).join('');
    return '<svg class="grafik" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Histogram distribusi nilai">' + grid + '<line x1="' + kiri + '" x2="' + W + '" y1="' + (H - bawah) + '" y2="' + (H - bawah) + '" stroke="#CBD5E1"/>' + batang + '</svg>';
  }

  function svgRombel(data) {
    // dua ukuran pada skala yang sama (0–100): rata-rata nilai dan % tuntas, batang berdampingan
    var W = 540, H = 240, kiri = 34, bawah = 34, atas = 18, n = Math.max(1, data.length), slot = (W - kiri - 10) / n, bw = Math.min(24, (slot - 18) / 2);
    var y = function (v) { return atas + (H - atas - bawah) * (1 - v / 100); };
    var grid = [0, 50, 100].map(function (v) { return '<line x1="' + kiri + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#E2E8F0"/><text x="' + (kiri - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>'; }).join('');
    var bar = function (x, v, w) { return v > 0 ? '<path d="M' + x + ',' + (H - bawah) + 'V' + (y(v) + 4) + 'q0,-4 4,-4h' + (bw - 8) + 'q4,0 4,4V' + (H - bawah) + 'z" fill="' + w + '"/>' : ''; };
    var isi = data.map(function (d, i) {
      var x0 = kiri + i * slot + (slot - 2 * bw - 2) / 2;
      return '<g><title>' + esc(d.rombel) + ': rata-rata ' + f1(d.rata) + ', tuntas ' + d.pct + '%</title>' + bar(x0, d.rata, WARNA[0]) + bar(x0 + bw + 2, d.pct, WARNA[1]) +
        '<text class="label-nilai" x="' + (x0 + bw / 2) + '" y="' + (y(d.rata) - 5) + '" text-anchor="middle">' + Math.round(d.rata) + '</text>' +
        '<text class="label-nilai" x="' + (x0 + bw * 1.5 + 2) + '" y="' + (y(d.pct) - 5) + '" text-anchor="middle">' + d.pct + '%</text>' +
        '<text x="' + (x0 + bw + 1) + '" y="' + (H - bawah + 18) + '" text-anchor="middle">' + esc(d.rombel) + '</text></g>';
    }).join('');
    return '<svg class="grafik" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Rata-rata dan ketuntasan per rombel">' + grid + '<line x1="' + kiri + '" x2="' + W + '" y1="' + (H - bawah) + '" y2="' + (H - bawah) + '" stroke="#CBD5E1"/>' + isi + '</svg>';
  }

  function laporanUjian(id) {
    PN.judul('Laporan Ujian', 'Laporan');
    PN.konten().innerHTML = '<p><a class="btn btn-ghost btn-sm" href="#/laporan">' + ikon('arrow-l', 'ic-sm') + 'Kembali</a></p><div id="lu-isi"><div class="kartu-blok" style="padding:20px"><div class="kerangka-muat"></div></div></div>';
    muatRekap(id, true).then(function (R) {
      var U = R.ujian, rows = R.peserta.filter(function (p) { return p.nilai !== null; });
      var nilai = rows.map(function (p) { return nilaiAkhir(p, R.aturan_remedial, U.batas_tuntas); });
      var rombel = rows.map(function (p) { return p.rombel; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
      var perRombel = rombel.map(function (rb) { var s = statistik(rows.filter(function (p) { return p.rombel === rb; }), U.batas_tuntas, R.aturan_remedial); return { rombel: rb, n: s.n, rata: s.rata, min: s.min, maks: s.maks, tuntas: s.tuntas, pct: Math.round(s.tuntas / s.n * 100) }; });
      var st = statistik(rows, U.batas_tuntas, R.aturan_remedial);
      var tinjau = R.soal.filter(function (q) { var a = R.analisis[q.id]; return a && (a.d < 0.2 || a.p < 0.2 || a.p > 0.9); });
      $('lu-isi').innerHTML = '<div class="kepala-bagian"><div><h2>' + esc(U.nama) + '</h2><p>' + esc(U.mapel) + ' · ' + esc(U.jenis) + ' · ' + PN.tanggal(U.tanggal) + ' · batas tuntas ' + U.batas_tuntas + '</p></div>' +
        '<div class="baris-aksi"><button class="btn btn-secondary" id="lu-lembar">' + ikon('printer', 'ic-sm') + 'Lembar hasil per siswa</button><button class="btn btn-secondary" id="lu-kelas">' + ikon('printer', 'ic-sm') + 'Daftar nilai per kelas</button><button class="btn btn-secondary" id="lu-cetak">' + ikon('printer', 'ic-sm') + 'Cetak laporan</button>' +
        '<button class="btn btn-primary" id="lu-excel">' + ikon('download', 'ic-sm') + 'Unduh Excel</button></div></div>' +
        '<div class="kartu-angka"><div class="angka"><div class="angka-kepala">Dinilai' + ikon('users') + '</div><b>' + (st.n || 0) + '</b><small>' + R.peserta.length + ' terjadwal</small></div>' +
        '<div class="angka"><div class="angka-kepala">Rata-rata' + ikon('chart') + '</div><b>' + f1(st.rata) + '</b><small>' + f1(st.min) + ' – ' + f1(st.maks) + '</small></div>' +
        '<div class="angka ok"><div class="angka-kepala">Tuntas' + ikon('check-c') + '</div><b>' + (st.n ? Math.round(st.tuntas / st.n * 100) + '%' : '-') + '</b><small>' + (st.tuntas || 0) + ' siswa</small></div>' +
        '<div class="angka warn"><div class="angka-kepala">Butir perlu ditinjau' + ikon('alert') + '</div><b>' + tinjau.length + '</b><small>dari ' + R.soal.length + ' soal</small></div></div>' +
        (st.n ? '<div class="kolom-dua"><section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Distribusi nilai</h2><p>Jumlah siswa per rentang nilai</p></div></div><div style="padding:12px 16px">' + svgHistogram(nilai) + '</div></section>' +
          '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Rata-rata &amp; ketuntasan per rombel</h2><p>Skala 0–100</p></div></div><div style="padding:12px 16px 4px">' + svgRombel(perRombel) + '</div>' +
          '<div class="legenda"><span><i style="background:' + WARNA[0] + '"></i>Rata-rata nilai</span><span><i style="background:' + WARNA[1] + '"></i>% siswa tuntas</span></div></section></div>' : '') +
        '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Per rombel</h2></div></div><table class="tabel tabel-ringkas"><thead><tr><th>Rombel</th><th class="kanan">Dinilai</th><th class="kanan">Rata-rata</th><th class="kanan">Terendah</th><th class="kanan">Tertinggi</th><th class="kanan">Tuntas</th></tr></thead><tbody>' +
        perRombel.map(function (d) { return '<tr><td><b>' + esc(d.rombel) + '</b></td><td class="kanan tnum">' + d.n + '</td><td class="kanan tnum">' + f1(d.rata) + '</td><td class="kanan tnum">' + f1(d.min) + '</td><td class="kanan tnum">' + f1(d.maks) + '</td><td class="kanan tnum">' + d.tuntas + ' (' + d.pct + '%)</td></tr>'; }).join('') + '</tbody></table></section>' +
        '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Analisis butir</h2><p>Tingkat kesukaran p (0 = sukar, 1 = mudah) dan daya pembeda D (27% atas − 27% bawah). ' + (R.analisis_tersimpan ? 'Tersimpan permanen saat verifikasi.' : 'Dihitung sementara dari Rekaman Jawaban.') + '</p></div></div>' +
        (Object.keys(R.analisis).length ? '<table class="tabel tabel-ringkas"><thead><tr><th>Soal</th><th>Jenis</th><th class="kanan">p</th><th class="kanan">D</th><th>Kategori</th></tr></thead><tbody>' +
          R.soal.map(function (q) { var a = R.analisis[q.id]; if (!a) return ''; var perlu = a.d < 0.2 || a.p < 0.2 || a.p > 0.9; return '<tr><td>' + q.no + '</td><td><span class="label-jenis">' + q.jenis + '</span></td><td class="kanan tnum">' + f1(a.p) + '</td><td class="kanan tnum">' + f1(a.d) + '</td><td>' + esc(a.kategori) + (perlu ? ' <span class="pill pill-warn">' + ikon('alert') + 'tinjau</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' :
          '<div class="kosong-isi"><p>Analisis butir belum tersedia (sakelar dimatikan atau belum ada nilai).</p></div>') + '</section>' +
        '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Hasil per siswa</h2><p>Urut nilai tertinggi</p></div></div><div class="tabel-gulir"><table class="tabel tabel-ringkas"><thead><tr><th>No</th><th>Nama</th><th>Rombel</th><th class="kanan">Nilai</th><th class="kanan">Remedial</th><th>Keterangan</th></tr></thead><tbody>' +
        rows.slice().sort(function (a, b) { return nilaiAkhir(b, R.aturan_remedial, U.batas_tuntas) - nilaiAkhir(a, R.aturan_remedial, U.batas_tuntas); }).map(function (p, i) {
          var a = nilaiAkhir(p, R.aturan_remedial, U.batas_tuntas);
          return '<tr><td>' + (i + 1) + '</td><td>' + esc(p.nama) + '</td><td>' + esc(p.rombel) + '</td><td class="kanan tnum"><b>' + f1(p.nilai) + '</b></td><td class="kanan tnum">' + f1(p.remedial) + '</td><td>' + (a >= U.batas_tuntas ? '<span class="pill pill-ok">Tuntas</span>' : '<span class="pill pill-danger">Belum tuntas</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div></section>';
      $('lu-excel').onclick = function () { unduhRekap(R, R.peserta); };
      $('lu-cetak').onclick = function () { cetakLaporan(R, perRombel, st, nilai); };
      $('lu-lembar').onclick = function () { cetakLembar(R, rows); };
      $('lu-kelas').onclick = function () { cetakNilaiKelas(R, ''); };
    }, function (e) { $('lu-isi').innerHTML = '<div class="alert alert-danger">' + ikon('alert') + '<span>' + esc(e.message) + '</span></div>'; });
  }

  function sekolahCetak() {
    var b = (PN.P.boot && PN.P.boot.sekolah) || {};
    return Promise.resolve({ nama: b.nama_sekolah, npsn: b.npsn, alamat: b.alamat, kabupaten: b.kabupaten, provinsi: b.provinsi, logo: b.logo, logo_kiri: b.logo_kiri,
      kop_instansi: b.kop_instansi, kop_dinas: b.kop_dinas, kontak: b.kontak, tempat_ttd: b.tempat_ttd, kepsek: b.kepsek_nama, nip_kepsek: b.kepsek_nip, tahun: b.tahun_pelajaran, semester: b.semester });
  }

  function cetakLaporan(R, perRombel, st, nilai) {
    var U = R.ujian, kop = window.MADMIN ? window.MADMIN.kopSekolah : function () { return ''; };
    sekolahCetak().then(function (s) {
      // v1.2.5: format dokumen sekolah (judul bergaris bawah, identitas, tabel ber-kepala abu-abu, tanda tangan guru & kepala sekolah)
      var M = window.MADMIN || {}, judul = M.judulDok ? M.judulDok('LAPORAN HASIL UJIAN', [String(U.nama || '').toUpperCase(), s.tahun ? 'TAHUN PELAJARAN ' + s.tahun : '']) : '<h2>Laporan Hasil ' + esc(U.nama) + '</h2>';
      var ttd = M.ttd ? M.ttd([{ atas: 'Mengetahui,', jabatan: 'Kepala Sekolah', nama: s.kepsek, nip: s.nip_kepsek },
        { atas: esc(M.tempatTtd(s)) + ', ' + M.tanggalId(), jabatan: 'Guru Mata Pelajaran', nama: (PN.P.pengguna || {}).nama, nip: '' }]) : '';
      PN.cetak('<div class="halaman" data-satu="0.82">' + kop(s) + judul +
        '<table class="tanpa-garis identitas-dok"><tr><td>Mata Pelajaran</td><td>:</td><td>' + esc(U.mapel) + '</td><td>Tanggal</td><td>:</td><td>' + PN.tanggal(U.tanggal) + '</td></tr>' +
        '<tr><td>Batas tuntas</td><td>:</td><td>' + U.batas_tuntas + '</td><td>Rata-rata</td><td>:</td><td>' + f1(st.rata) + ' · tuntas ' + (st.n ? Math.round(st.tuntas / st.n * 100) : 0) + '%</td></tr></table>' +
        '<table class="tabel-dok"><thead><tr><th>Rombel</th><th>Dinilai</th><th>Rata-rata</th><th>Terendah</th><th>Tertinggi</th><th>Tuntas</th></tr></thead><tbody>' + perRombel.map(function (d) { return '<tr><td>' + esc(d.rombel) + '</td><td class="tengah">' + d.n + '</td><td class="tengah">' + f1(d.rata) + '</td><td class="tengah">' + f1(d.min) + '</td><td class="tengah">' + f1(d.maks) + '</td><td class="tengah">' + d.tuntas + ' (' + d.pct + '%)</td></tr>'; }).join('') + '</tbody></table>' +
        '<div style="margin:6mm 0">' + svgHistogram(nilai) + '</div>' +
        (Object.keys(R.analisis).length ? '<p style="margin:4mm 0 1.5mm;font-weight:700">Analisis butir soal</p><table class="tabel-dok"><thead><tr><th>Soal</th><th>Jenis</th><th>p</th><th>D</th><th>Kategori</th></tr></thead><tbody>' + R.soal.map(function (q) { var a = R.analisis[q.id]; return a ? '<tr><td class="tengah">' + q.no + '</td><td>' + q.jenis + '</td><td class="tengah">' + f1(a.p) + '</td><td class="tengah">' + f1(a.d) + '</td><td>' + esc(a.kategori) + '</td></tr>' : ''; }).join('') + '</tbody></table>' : '') + ttd + '</div>', 'Laporan ' + U.nama);
    });
  }

  /** v1.2.7: daftar nilai per kelas, format dokumen sekolah; "semua kelas" = satu lembar per kelas. */
  function cetakNilaiKelas(R, rombel) {
    var U = R.ujian, M = window.MADMIN || {}, kelas = rombel ? [rombel] : daftarRombel(R);
    sekolahCetak().then(function (s) {
      var halaman = kelas.map(function (rb) {
        var rows = R.peserta.filter(function (p) { return p.rombel === rb; }).sort(urutNama);
        var st = statistik(rows, U.batas_tuntas, R.aturan_remedial);
        var judul = M.judulDok ? M.judulDok('DAFTAR NILAI ' + String(U.jenis || '').toUpperCase(), [String(U.nama || '').toUpperCase(), s.tahun ? 'TAHUN PELAJARAN ' + s.tahun + (s.semester ? ' · SEMESTER ' + String(s.semester).toUpperCase() : '') : '']) : '<h2>Daftar Nilai</h2>';
        var ttd = M.ttd ? M.ttd([{ atas: 'Mengetahui,', jabatan: 'Kepala Sekolah', nama: s.kepsek, nip: s.nip_kepsek },
          { atas: esc(M.tempatTtd(s)) + ', ' + M.tanggalId(), jabatan: 'Guru Mata Pelajaran', nama: (PN.P.pengguna || {}).nama, nip: '' }]) : '';
        return '<div class="halaman" data-satu="0.8">' + (M.kopSekolah ? M.kopSekolah(s) : '') + judul +
          '<table class="tanpa-garis identitas-dok"><tr><td>Mata Pelajaran</td><td>:</td><td>' + esc(U.mapel) + '</td><td>Kelas</td><td>:</td><td><b>' + esc(rb) + '</b></td></tr>' +
          '<tr><td>Tanggal ujian</td><td>:</td><td>' + PN.tanggal(U.tanggal) + '</td><td>KKTP</td><td>:</td><td>' + U.batas_tuntas + '</td></tr></table>' +
          '<table class="tabel-dok nilai-kelas"><thead><tr><th style="width:9mm">No</th><th style="width:22mm">NIS</th><th>Nama Peserta Didik</th><th style="width:20mm">Skor</th><th style="width:15mm">Nilai</th><th style="width:17mm">Remedial</th><th style="width:15mm">Nilai Akhir</th><th style="width:25mm">Keterangan</th></tr></thead><tbody>' +
          rows.map(function (p, i) {
            var a = nilaiAkhir(p, R.aturan_remedial, U.batas_tuntas);
            var ket = a === null ? (p.kehadiran === 'Tidak hadir' ? 'Tidak hadir' : 'Belum dinilai') : (p.esai_pending > 0 || p.status === 'Menunggu esai') ? 'Belum dikoreksi' : a >= U.batas_tuntas ? 'Tuntas' : 'Belum tuntas';
            return '<tr><td class="tengah">' + (i + 1) + '</td><td class="tengah">' + esc(p.nis || '-') + '</td><td>' + esc(p.nama) + '</td><td class="tengah">' + (p.skor !== null && p.maks ? f1(p.skor) + '/' + f1(p.maks) : '-') + '</td>' +
              '<td class="tengah">' + f1(p.nilai) + '</td><td class="tengah">' + f1(p.remedial) + '</td><td class="tengah"><b>' + (a === null ? '-' : f1(a)) + '</b></td><td>' + ket + '</td></tr>';
          }).join('') + '</tbody></table>' +
          '<div class="penutup-dok"><table class="tanpa-garis ringkas-dok"><tr><td>Rata-rata</td><td>: ' + f1(st.rata) + '</td><td>Tertinggi</td><td>: ' + f1(st.maks) + '</td><td>Terendah</td><td>: ' + f1(st.min) + '</td></tr>' +
          '<tr><td>Tuntas</td><td>: ' + (st.tuntas || 0) + ' dari ' + (st.n || 0) + ' siswa (' + (st.n ? Math.round(st.tuntas / st.n * 100) : 0) + '%)</td><td>Belum tuntas</td><td>: ' + (st.n ? st.n - st.tuntas : 0) + '</td><td>Tidak hadir</td><td>: ' + rows.filter(function (p) { return p.kehadiran === 'Tidak hadir'; }).length + '</td></tr></table>' + ttd + '</div></div>';
      });
      PN.cetak(halaman.join(''), 'Daftar Nilai ' + U.mapel + ' ' + (rombel || 'semua kelas'));
    });
  }

  function cetakLembar(R, rows) {
    var U = R.ujian;
    sekolahCetak().then(function (s) {
      var blok = rows.slice().sort(function (a, b) { return a.rombel.localeCompare(b.rombel) || a.nama.localeCompare(b.nama); }).map(function (p) {
        var a = nilaiAkhir(p, R.aturan_remedial, U.batas_tuntas);
        return '<div style="border:1px solid #000;padding:4mm;margin-bottom:4mm;break-inside:avoid"><b>' + esc(s.nama || '') + ' · Lembar Hasil Ujian</b><table class="tanpa-garis" style="margin-top:2mm">' +
          '<tr><td style="width:40mm">Nama</td><td>: <b>' + esc(p.nama) + '</b> (' + esc(p.rombel) + ')</td></tr><tr><td>Ujian / mapel</td><td>: ' + esc(U.nama) + ' / ' + esc(U.mapel) + '</td></tr>' +
          '<tr><td>Nilai</td><td>: <b>' + f1(p.nilai) + '</b>' + (p.remedial !== null ? ' · remedial ' + f1(p.remedial) : '') + ' · ' + (a >= U.batas_tuntas ? 'Tuntas' : 'Belum tuntas') + ' (batas ' + U.batas_tuntas + ')</td></tr>' +
          '<tr><td>Kode bukti</td><td>: ' + esc(p.kode || '-') + '</td></tr><tr><td>Batas sanggah</td><td>: ' + (U.sanggah_sampai ? PN.tanggalJam(U.sanggah_sampai) : 'sesuai pengumuman sekolah') + '</td></tr></table></div>';
      });
      PN.cetak('<div class="halaman">' + blok.join('') + '</div>', 'Lembar hasil ' + U.nama);
    });
  }

  // =========================================================================
  // W-31 Beranda kepala sekolah: rekap nilai di bawah ringkasan pelaksanaan
  // =========================================================================
  PN.BERANDA.kepsek = function () {
    return '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Rekap nilai &amp; ketuntasan</h2><p>Per mapel dan rombel</p></div><a class="btn btn-secondary btn-sm" href="#/laporan">Semua laporan</a></div><div id="kp-rekap"><div style="padding:20px"><div class="kerangka-muat"></div></div></div></section>';
  };
  PN.BERANDA.kepsek_pasang = function () {
    if (PN.P.boot && PN.P.boot.mode_ujian) { $('kp-rekap').innerHTML = '<div class="kosong-isi"><p>Rekap nilai ditampilkan setelah semua sesi ujian selesai.</p></div>'; return; }
    PN.panggil('rekapSekolah', {}, { timeout: 120000 }).then(function (r) { var el = $('kp-rekap'); if (el) el.innerHTML = r.ok ? tabelRekapSekolah(r.data.ujian.slice(0, 8)) : '<div class="kosong-isi"><p>' + esc(r.pesan) + '</p></div>'; });
  };

  PN.daftar('nilai', halamanNilai);
  PN.daftar('laporan', halamanLaporan);
})();
