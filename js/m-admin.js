/* m-admin.js — Modul admin: Beranda (W-20 tambahan), Cek Kesiapan (W-21), Peserta (W-22), Guru & Data Sekolah (W-23),
 * Jadwal Ujian (W-24), Cetak Dokumen (W-25), Pengaturan (W-27), dan Berita Acara (W-29).
 */
(function () {
  'use strict';
  var PN = window.PANEL, $ = PN.$, esc = PN.esc, ikon = PN.ikon;
  var JENIS_UJIAN = ['Ulangan Harian', 'UTS', 'UAS', 'PTS', 'PAS', 'PAT', 'Susulan', 'Remedial', 'Lainnya'];
  var A = { ds: null, ujian: null, cari: '', rombel: '', status: 'aktif', hal: 0, pilih: {}, pilihStaf: {}, lihatSandi: false };
  document.addEventListener('cbt:ganti-peran', function () { A.ds = null; A.ujian = null; A.cari = ''; A.rombel = ''; A.hal = 0; A.pilih = {}; A.pilihStaf = {}; });
  var admin = function () { return PN.P.peran === 'admin'; };

  function muatSekolah(segar) {
    if (A.ds && !segar) return Promise.resolve(A.ds);
    return PN.panggil('dataSekolah', {}).then(function (r) { if (!r.ok) throw new Error(r.pesan); A.ds = r.data; return A.ds; });
  }
  function muatUjian(segar) {
    if (A.ujian && !segar) return Promise.resolve(A.ujian);
    return PN.panggil('daftarUjian', {}).then(function (r) { if (!r.ok) throw new Error(r.pesan); A.ujian = r.data; return A.ujian; });
  }
  // v1.2.5: daftar paket di form jadwal selalu dicek ke server di latar, sehingga paket yang baru dibuat/dikunci guru
  // langsung muncul (perangkat admin dan guru bisa berbeda). Form tampil seketika; pilihan paket diperbarui tanpa mengganggu isian.
  // v1.2.7: sekaligus memastikan jadwal yang sedang diubah masih ada di server. Daftar di tab/perangkat lain bisa
  // masih menyimpan jadwal yang sudah dihapus; tanpa pemeriksaan ini guru baru tahu setelah mengisi form dan menyimpan.
  function segarkanPilihanPaket(pilih, idCek) {
    return PN.panggil('daftarUjian', {}, { segar: true }).then(function (r) {
      var el = $('je-paket');
      if (!r.ok || !el) return;
      A.ujian = r.data; A.jadwalT = Date.now();
      if (idCek && A.edit === idCek && !r.data.ujian.some(function (u) { return u.id === idCek; })) { jadwalHilang(); return; }
      var nilai = el.value || pilih || '';
      el.innerHTML = opsiPaket(r.data.paket, nilai);
      el.value = nilai;
    });
  }
  /** v1.2.8: batalkan ujian yang terlanjur dijalankan (salah paket, simulasi). Nama ujian harus diketik sebagai konfirmasi. */
  function batalkanUjian(u) {
    if (!u) return;
    PN.modal('<div class="modal-kepala"><h2 style="font-size:19px">Batalkan ujian?</h2></div><div class="modal-isi">' +
      '<p><b>' + esc(u.nama) + '</b> · ' + PN.tanggal(u.tanggal) + ' · ' + u.sesi.length + ' sesi</p>' +
      '<p>Untuk ujian yang <b>salah paket</b> atau <b>simulasi</b>. Jadwal, sesi, nilai, dan koreksinya <b>dihapus</b> dari aplikasi; ' +
      'file Rekaman Jawaban dipindah ke Sampah Google Drive (bisa dipulihkan 30 hari). Semua sesinya harus sudah ditutup.</p>' +
      (['Terverifikasi', 'Dipublikasi'].indexOf(u.status) > -1 ? '<div class="alert alert-danger">' + ikon('alert') + '<span>Nilai ujian ini sudah <b>' + esc(u.status.toLowerCase()) + '</b>. Setelah dibatalkan, nilainya hilang dari rekap dan dari halaman siswa.</span></div>' : '') +
      '<label class="field" style="margin-top:12px"><span class="label">Ketik nama ujian untuk konfirmasi</span><input class="input" id="bt-nama" autocomplete="off" placeholder="' + esc(u.nama) + '"></label>' +
      '<div id="bt-galat" class="alert alert-danger" hidden>' + ikon('alert') + '<span></span></div></div>' +
      '<div class="modal-kaki"><button type="button" class="btn btn-secondary" data-bt="0">Tidak</button><button type="button" class="btn btn-danger" data-bt="1" disabled>Batalkan ujian</button></div>');
    var inp = $('bt-nama'), ya = document.querySelector('[data-bt="1"]');
    inp.focus();
    inp.oninput = function () { ya.disabled = inp.value.trim() !== String(u.nama).trim(); };
    $('modal-isi').onclick = function (e) {
      var b = e.target.closest('[data-bt]'); if (!b) return;
      if (b.getAttribute('data-bt') === '0') { PN.tutupModal(); return; }
      ya.disabled = true; ya.textContent = 'Membatalkan…';
      PN.panggil('batalkanUjian', { id: u.id, konfirmasi: inp.value }).then(function (r) {
        if (!r.ok) {
          var g = $('bt-galat'); g.hidden = false; g.querySelector('span').textContent = r.pesan;
          ya.disabled = false; ya.textContent = 'Batalkan ujian'; return;
        }
        PN.tutupModal();
        PN.toast('Ujian dibatalkan: ' + r.data.sesi + ' sesi dan ' + r.data.nilai + ' nilai dihapus.', 'ok', 6000);
        PN.lupakan('ujian'); A.ujian = null;
        if ($('jd-daftar')) halamanJadwal([]);
        PN.segarkanBoot();
      });
    };
  }

  /** Jadwal yang dibuka di editor sudah tidak ada di server (dihapus/diarsipkan dari tab atau perangkat lain). */
  function jadwalHilang() {
    var el = $('je-isi'); if (!el) return;
    A.edit = null; A.ujian = null; PN.lupakan('ujian'); if (PN.buangDaftar) PN.buangDaftar('daftarUjian');
    el.innerHTML = '<section class="kartu-blok"><div class="kosong-isi">' + ikon('alert') + '<p><b>Jadwal ini sudah tidak ada.</b></p>' +
      '<p>Jadwal sudah dihapus atau diarsipkan, mungkin dari tab atau perangkat lain. Perubahan di halaman ini tidak disimpan.</p>' +
      '<div class="baris-aksi" style="justify-content:center;margin-top:14px"><a class="btn btn-primary" href="#/jadwal">Kembali ke daftar jadwal</a>' +
      '<a class="btn btn-secondary" href="#/jadwal/baru">Buat jadwal baru</a></div></div></section>';
  }
  // v1.2.7: kembali ke tab panel → daftar jadwal disegarkan dari server, dan jadwal yang sedang diubah diperiksa masih ada.
  // Paling sering sekali per 15 detik; tidak berjalan di halaman lain.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || !API.peranAktif() || Date.now() - (A.jadwalT || 0) < 15000) return;
    var daftar = $('jd-daftar'), edit = $('je-paket') && A.edit;
    if (!daftar && !edit) return;
    A.jadwalT = Date.now();
    if (edit) { segarkanPilihanPaket($('je-paket').value, A.edit); return; }
    var lama = A.ujian ? JSON.stringify(A.ujian.ujian) : '';
    PN.panggil('daftarUjian', {}, { segar: true }).then(function (r) {
      if (!r.ok || !$('jd-daftar') || JSON.stringify(r.data.ujian) === lama) return;
      PN.lupakan('ujian'); A.ujian = r.data; halamanJadwal([]);
    });
  });
  function opsiPaket(daftar, pilih) {
    return '<option value="">Pilih paket…</option>' + daftar.map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (pilih === p.id ? ' selected' : '') + '>' + esc(p.nama) + ' (' + p.jumlah_soal + ' soal' + (p.status === 'Dikunci' ? '' : ', DRAF') + ')</option>';
    }).join('');
  }
  function galatHalaman(e) { PN.konten().innerHTML = '<section class="kartu-blok"><div class="kosong-isi">' + ikon('alert') + '<p><b>' + esc(e.message || e) + '</b></p></div></section>'; }
  function tanggalInput(ms) { var d = new Date(ms); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function waktuInput(ms) { var d = new Date(ms); return tanggalInput(ms) + 'T' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function dariWaktuInput(v) { var t = new Date(v).getTime(); return isNaN(t) ? 0 : t; }
  function pillStatusUjian(s) {
    var k = { Draf: 'pill-idle', Terjadwal: 'pill-info', Siap: 'pill-ok', Berlangsung: 'pill-warn', Selesai: 'pill-done', Dikoreksi: 'pill-done', Terverifikasi: 'pill-ok', Dipublikasi: 'pill-ok' }[s] || 'pill-idle';
    return '<span class="pill ' + k + '">' + esc(s) + '</span>';
  }
  // =========================================================================
  // Dokumen cetak: kop surat, judul, tanda tangan (format dokumen ujian sekolah)
  // =========================================================================
  function gambarSah(u) { return /^https:\/\/\S+$/.test(u || '') || /^data:image\/(png|jpeg|webp);base64,/.test(u || ''); }
  function barisInstansi(s) {
    if (s.kop_instansi) return s.kop_instansi;
    var k = String(s.kabupaten || '').trim();
    return k ? 'PEMERINTAH ' + (/^(kab|kota)/i.test(k) ? k : 'KABUPATEN ' + k) : '';
  }
  function kopSekolah(s) {
    s = s || {};
    var kiri = gambarSah(s.logo_kiri) ? s.logo_kiri : gambarSah(s.logo) ? s.logo : '', kanan = gambarSah(s.logo_kiri) && gambarSah(s.logo) ? s.logo : '';
    var alamat = [s.alamat, s.kabupaten && String(s.alamat || '').toLowerCase().indexOf(String(s.kabupaten).toLowerCase()) < 0 ? s.kabupaten : '', s.provinsi && String(s.alamat || '').toLowerCase().indexOf(String(s.provinsi).toLowerCase()) < 0 ? s.provinsi : ''].filter(Boolean).join(', ');
    return '<div class="kop"><div class="kop-logo">' + (kiri ? '<img src="' + esc(kiri) + '" alt="">' : '') + '</div><div class="kop-teks">' +
      (barisInstansi(s) ? '<div class="kop-1">' + esc(barisInstansi(s)) + '</div>' : '') +
      (s.kop_dinas ? '<div class="kop-2">' + esc(s.kop_dinas) + '</div>' : '') +
      '<div class="kop-3">' + esc(s.nama || 'Nama Sekolah') + '</div>' +
      '<div class="kop-4">' + esc(alamat) + (s.npsn ? (alamat ? ' · ' : '') + 'NPSN ' + esc(s.npsn) : '') + '</div>' +
      (s.kontak ? '<div class="kop-4">' + esc(s.kontak) + '</div>' : '') +
      '</div><div class="kop-logo">' + (kanan ? '<img src="' + esc(kanan) + '" alt="">' : '') + '</div></div>';
  }
  /** Baris "TAHUN PELAJARAN …" hanya bila nama ujian belum memuat tahunnya. */
  function barisTahun(nama, sek, tambahan) { return String(nama || '').indexOf(sek.tahun || '§') > -1 ? '' : 'TAHUN PELAJARAN ' + (sek.tahun || '') + (tambahan || ''); }
  function judulDok(utama, baris) {
    return '<div class="judul-dok"><h2>' + esc(utama) + '</h2>' + (baris || []).filter(Boolean).map(function (b) { return '<p>' + esc(b) + '</p>'; }).join('') + '</div>';
  }
  function tempatTtd(s) { return s.tempat_ttd || String(s.kabupaten || '').replace(/^(kabupaten|kab\.?|kota)\s+/i, '') || '……………'; }
  function tanggalId(ms) { return new Date(ms || Date.now()).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function zonaWaktu() { var o = -new Date().getTimezoneOffset() / 60; return o === 8 ? 'WITA' : o === 9 ? 'WIT' : 'WIB'; }
  /** Blok tanda tangan: kolom = [{atas, jabatan, nama, nip}] (kosong = sel kosong). */
  function ttd(kolom) {
    return '<div class="ttd-dok">' + kolom.map(function (k) {
      if (!k) return '<div></div>';
      return '<div>' + (k.atas ? '<div>' + k.atas + '</div>' : '') + '<div>' + esc(k.jabatan) + ',</div><div class="ruang-ttd"></div>' +
        '<div class="nama-ttd">' + esc(k.nama || '………………………………') + '</div><div>NIP. ' + esc(k.nip || '……………………………') + '</div></div>';
    }).join('') + '</div>';
  }
  /** Logo diperkecil di browser (≤ 240 px) agar muat di satu sel Pengaturan dan cepat dimuat. */
  function kecilkanLogo(file) {
    return new Promise(function (ok, gagal) {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { gagal(new Error('Pilih gambar PNG atau JPG.')); return; }
      var r = new FileReader();
      r.onerror = function () { gagal(new Error('Gambar tidak bisa dibaca.')); };
      r.onload = function () {
        var img = new Image();
        img.onerror = function () { gagal(new Error('Gambar tidak bisa dibaca.')); };
        img.onload = function () {
          var coba = [['image/png', 240, 1], ['image/jpeg', 240, 0.88], ['image/jpeg', 180, 0.82], ['image/jpeg', 130, 0.75]];
          for (var i = 0; i < coba.length; i++) {
            var sk = Math.min(1, coba[i][1] / Math.max(img.width, img.height)), cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(img.width * sk)); cv.height = Math.max(1, Math.round(img.height * sk));
            var x = cv.getContext('2d');
            if (coba[i][0] === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); }
            x.drawImage(img, 0, 0, cv.width, cv.height);
            var url = cv.toDataURL(coba[i][0], coba[i][2]);
            if (url.length <= 45000) { ok(url); return; }
          }
          gagal(new Error('Gambar logo terlalu rumit. Gunakan gambar yang lebih sederhana.'));
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }
  function terbilang(n) {
    var a = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
    n = Math.floor(n);
    if (n < 12) return a[n];
    if (n < 20) return terbilang(n - 10) + ' belas';
    if (n < 100) return terbilang(Math.floor(n / 10)) + ' puluh' + (n % 10 ? ' ' + terbilang(n % 10) : '');
    if (n < 200) return 'seratus' + (n > 100 ? ' ' + terbilang(n - 100) : '');
    if (n < 1000) return terbilang(Math.floor(n / 100)) + ' ratus' + (n % 100 ? ' ' + terbilang(n % 100) : '');
    if (n < 2000) return 'seribu' + (n > 1000 ? ' ' + terbilang(n - 1000) : '');
    return terbilang(Math.floor(n / 1000)) + ' ribu' + (n % 1000 ? ' ' + terbilang(n % 1000) : '');
  }
  function daftarRombel(peserta) { var r = {}; peserta.forEach(function (p) { if (p.rombel) r[p.rombel] = 1; }); return Object.keys(r).sort().join(', ') || '-'; }

  // =========================================================================
  // Beranda admin: langkah awal, ujian mendatang, masa sanggah (W-20, W-19 ringkas)
  // =========================================================================
  PN.BERANDA.admin = function () {
    var d = (PN.P.boot && PN.P.boot.data) || {}, L = d.langkah || {};
    var langkah = [
      ['identitas', L.identitas, 'Isi identitas sekolah', '#/pengaturan'],
      ['mapel', L.mapel && L.rombel && L.ruang, 'Tambahkan mapel, rombel, dan ruang', '#/staf/mapel'],
      ['guru', L.guru, 'Impor guru beserta mapel & rombel yang diampu', '#/staf'],
      ['peserta', L.peserta, 'Impor peserta dari Excel Dapodik', '#/peserta'],
      ['paket', L.paket_kunci, 'Guru mengunggah soal dan mengunci paket', '#/beranda'],
      ['ujian', L.ujian, 'Buat jadwal ujian, cetak kartu, jalankan Cek Kesiapan', '#/jadwal']
    ];
    var belum = langkah.filter(function (x) { return !x[1]; }).length;
    var h = '';
    if (belum) {
      h += '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Langkah awal</h2><p>' + (langkah.length - belum) + ' dari ' + langkah.length + ' langkah selesai</p></div></div><ol class="langkah-awal">' +
        langkah.map(function (x) {
          return '<li class="' + (x[1] ? 'selesai' : '') + '"><span class="tanda">' + (x[1] ? ikon('check') : '') + '</span><span>' + esc(x[2]) + '</span>' +
            (x[1] ? '' : '<a class="btn btn-secondary btn-sm" href="' + x[3] + '">Buka</a>') + '</li>';
        }).join('') + '</ol></section>';
    }
    if ((d.sanggah_segera || []).length) {
      h += '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Rekaman Jawaban segera dihapus</h2><p>Masa sanggah berakhir dalam 3 hari. Perpanjang bila sanggahan belum selesai.</p></div></div><div class="tugas">' +
        d.sanggah_segera.map(function (u) {
          return '<div class="tugas-item"><div><h3>' + esc(u.nama) + '</h3><p>Dihapus ' + PN.tanggalJam(u.sg) + '</p></div><button class="btn btn-secondary" data-perpanjang="' + esc(u.id) + '">Perpanjang 7 hari</button></div>';
        }).join('') + '</div></section>';
    }
    if ((d.ujian_mendatang || []).length) {
      h += '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Ujian mendatang</h2><p>Jalankan Cek Kesiapan sebelum hari ujian.</p></div><a class="btn btn-secondary btn-sm" href="#/jadwal">Semua jadwal</a></div><div class="tugas">' +
        d.ujian_mendatang.map(function (u) {
          return '<div class="tugas-item"><div><h3>' + esc(u.nama) + ' ' + pillStatusUjian(u.st) + '</h3><p>' + PN.tanggal(u.t) + '</p></div><a class="btn btn-primary" href="#/kesiapan/' + encodeURIComponent(u.id) + '">' + ikon('shield', 'ic-sm') + 'Cek Kesiapan</a></div>';
        }).join('') + '</div></section>';
    }
    return h;
  };
  PN.BERANDA.admin_pasang = function () {
    PN.konten().querySelectorAll('[data-perpanjang]').forEach(function (b) {
      b.onclick = function () {
        b.disabled = true;
        PN.panggil('perpanjangSanggah', { id_ujian: b.getAttribute('data-perpanjang'), hari: 7 }).then(function (r) {
          if (!r.ok) { b.disabled = false; PN.toast(r.pesan, 'danger'); return; }
          PN.toast('Masa sanggah diperpanjang sampai ' + PN.tanggalJam(r.data.sanggah_sampai) + '.', 'ok'); PN.segarkanBoot();
        });
      };
    });
  };

  // =========================================================================
  // W-22 Peserta
  // =========================================================================
  function halamanPeserta() {
    PN.judul('Peserta');
    PN.konten().innerHTML = PN.bannerMode() + '<div class="kepala-bagian"><div><h2>Peserta didik</h2><p>Akun siswa dibuat otomatis saat impor: username dari NIS, password 6 karakter untuk kartu ujian.</p></div>' +
      '<div class="baris-aksi"><button class="btn btn-secondary" id="ps-tambah">' + ikon('plus', 'ic-sm') + 'Tambah</button><button class="btn btn-primary" id="ps-impor">' + ikon('upload', 'ic-sm') + 'Impor Excel Dapodik</button></div></div>' +
      '<section class="kartu-blok"><div class="bilah-saring"><label class="cari">' + ikon('search', 'ic-sm') + '<input class="input" id="ps-cari" placeholder="Cari nama, NIS, NISN, username…" value="' + esc(A.cari) + '"></label>' +
      '<select class="input" id="ps-rombel"><option value="">Semua rombel</option></select>' +
      '<select class="input" id="ps-status"><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option><option value="">Semua</option></select>' +
      '<label class="sakelar"><input type="checkbox" id="ps-lihat"' + (A.lihatSandi ? ' checked' : '') + '><i></i><span class="kecil">Tampilkan password</span></label></div>' +
      '<div id="ps-massal" class="bilah-saring" hidden></div><div id="ps-tabel"><div style="padding:20px"><div class="kerangka-muat"></div></div></div></section>';
    $('ps-status').value = A.status;
    var t = null;
    $('ps-cari').oninput = function () { var v = this.value; clearTimeout(t); t = setTimeout(function () { A.cari = v.trim().toLowerCase(); A.hal = 0; renderPeserta(); }, 300); };
    $('ps-rombel').onchange = function () { A.rombel = this.value; A.hal = 0; renderPeserta(); };
    $('ps-status').onchange = function () { A.status = this.value; A.hal = 0; renderPeserta(); };
    $('ps-lihat').onchange = function () { A.lihatSandi = this.checked; renderPeserta(); };
    $('ps-impor').onclick = imporPeserta;
    $('ps-tambah').onclick = function () { ubahPeserta(null); };
    muatSekolah(true).then(function (ds) {
      $('ps-rombel').innerHTML = '<option value="">Semua rombel</option>' + ds.master.rombel.map(function (r) { return '<option' + (A.rombel === r.nama ? ' selected' : '') + '>' + esc(r.nama) + '</option>'; }).join('');
      renderPeserta();
    }, galatHalaman);
  }

  function saringPeserta() {
    return (A.ds ? A.ds.peserta : []).filter(function (p) {
      return (!A.rombel || p.rombel === A.rombel) && (!A.status || p.status === A.status) &&
        (!A.cari || (p.nama + ' ' + p.nis + ' ' + p.nisn + ' ' + p.username).toLowerCase().indexOf(A.cari) > -1);
    }).sort(function (a, b) { return a.rombel.localeCompare(b.rombel) || a.nama.localeCompare(b.nama); });
  }

  function renderPeserta() {
    var el = $('ps-tabel'); if (!el || !A.ds) return;
    var d = saringPeserta(), per = 50, hal = Math.min(A.hal, Math.max(0, Math.ceil(d.length / per) - 1));
    if (!d.length) { el.innerHTML = '<div class="kosong-isi">' + ikon('users') + '<p><b>' + (A.ds.peserta.length ? 'Tidak ada peserta yang cocok.' : 'Belum ada peserta.') + '</b></p><p>Impor dari file Excel ekspor Dapodik.</p></div>'; renderMassalPeserta(); return; }
    el.innerHTML = '<div class="tabel-gulir"><table class="tabel tabel-ringkas tabel-responsif"><thead><tr><th><input type="checkbox" class="kotak-cek" id="ps-semua" aria-label="Pilih semua"></th><th>Nama</th><th>Rombel</th><th>Username</th><th>Password kartu</th><th>Status</th><th></th></tr></thead><tbody>' +
      d.slice(hal * per, hal * per + per).map(function (p) {
        return '<tr class="' + (A.pilih[p.id] ? 'pilih' : '') + '"><td><input type="checkbox" class="kotak-cek" data-cek="' + esc(p.id) + '"' + (A.pilih[p.id] ? ' checked' : '') + ' aria-label="Pilih ' + esc(p.nama) + '"></td>' +
          '<td class="utama-sel"><b>' + esc(p.nama) + '</b><span class="sub">NIS ' + esc(p.nis || '-') + ' · NISN ' + esc(p.nisn || '-') + ' · ' + esc(p.jk || '-') + '</span></td>' +
          '<td data-l="Rombel">' + esc(p.rombel) + '</td><td data-l="Username" class="mono">' + esc(p.username) + '</td>' +
          '<td data-l="Password" class="mono">' + (A.lihatSandi ? esc(p.password || '') : '••••••') + '</td>' +
          '<td>' + (p.status === 'nonaktif' ? '<span class="pill pill-idle">Nonaktif</span>' : '<span class="pill pill-ok">Aktif</span>') + '</td>' +
          '<td class="aksi"><button class="btn btn-secondary btn-sm" data-ubah="' + esc(p.id) + '">' + ikon('edit', 'ic-sm') + 'Ubah</button></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="halaman-nav"><span>' + d.length + ' peserta · halaman ' + (hal + 1) + ' dari ' + Math.ceil(d.length / per) + '</span><span class="baris-aksi">' +
      '<button class="btn btn-secondary btn-sm" data-hal="' + (hal - 1) + '"' + (hal ? '' : ' disabled') + '>Sebelumnya</button><button class="btn btn-secondary btn-sm" data-hal="' + (hal + 1) + '"' + ((hal + 1) * per < d.length ? '' : ' disabled') + '>Berikutnya</button></span></div>';
    el.onclick = function (e) {
      var h = e.target.closest('[data-hal]'); if (h) { A.hal = Number(h.getAttribute('data-hal')); renderPeserta(); return; }
      var u = e.target.closest('[data-ubah]'); if (u) ubahPeserta(A.ds.peserta.filter(function (x) { return x.id === u.getAttribute('data-ubah'); })[0]);
    };
    el.onchange = function (e) {
      if (e.target.id === 'ps-semua') { d.slice(hal * per, hal * per + per).forEach(function (p) { if (e.target.checked) A.pilih[p.id] = 1; else delete A.pilih[p.id]; }); renderPeserta(); return; }
      var c = e.target.closest('[data-cek]'); if (!c) return;
      if (c.checked) A.pilih[c.getAttribute('data-cek')] = 1; else delete A.pilih[c.getAttribute('data-cek')];
      c.closest('tr').classList.toggle('pilih', c.checked); renderMassalPeserta();
    };
    renderMassalPeserta();
  }

  function renderMassalPeserta() {
    var el = $('ps-massal'); if (!el) return;
    var ids = Object.keys(A.pilih);
    el.hidden = !ids.length;
    el.innerHTML = '<b>' + ids.length + ' dipilih</b><span class="spasi"></span><button class="btn btn-secondary btn-sm" data-m="kartu">' + ikon('printer', 'ic-sm') + 'Cetak kartu</button>' +
      '<button class="btn btn-secondary btn-sm" data-m="reset">' + ikon('key', 'ic-sm') + 'Reset password</button><button class="btn btn-secondary btn-sm" data-m="nonaktif">Nonaktifkan</button>' +
      '<button class="btn btn-secondary btn-sm" data-m="aktif">Aktifkan</button><button class="btn btn-ghost btn-sm" data-m="batal">Batal</button>';
    el.onclick = function (e) {
      var b = e.target.closest('[data-m]'); if (!b) return;
      var m = b.getAttribute('data-m'), daftar = A.ds.peserta.filter(function (p) { return A.pilih[p.id]; });
      if (m === 'batal') { A.pilih = {}; renderPeserta(); return; }
      if (m === 'kartu') { cetakKartu(daftar.map(function (p) { return { nama: p.nama, nis: p.nis, nisn: p.nisn, rombel: p.rombel, username: p.username, password: p.password }; })); return; }
      if (m === 'reset') {
        PN.konfirmasi('Reset password ' + ids.length + ' siswa?', '<p>Password kartu lama tidak berlaku lagi. Cetak ulang kartu siswa tersebut setelah ini.</p>', 'Reset password', true).then(function (ya) {
          if (!ya) return;
          PN.panggil('resetSandiPeserta', { ids: ids }).then(function (r) {
            if (!r.ok) { PN.toast(r.pesan, 'danger'); return; }
            A.ds.peserta.forEach(function (p) { if (r.data.password[p.id]) p.password = r.data.password[p.id]; });
            PN.toast('Password ' + ids.length + ' siswa direset. Cetak ulang kartunya.', 'ok', 6000); renderPeserta();
          });
        });
        return;
      }
      PN.panggil('simpanPeserta', { baris: ids.map(function (id) { return { id: id, status: m }; }) }).then(function (r) {
        if (!r.ok) { PN.toast(r.pesan, 'danger'); return; }
        A.ds.peserta.forEach(function (p) { if (A.pilih[p.id]) p.status = m; });
        A.pilih = {}; PN.toast(ids.length + ' peserta di' + (m === 'aktif' ? 'aktifkan.' : 'nonaktifkan.'), 'ok'); renderPeserta();
      });
    };
  }

  function ubahPeserta(p) {
    var rombel = A.ds.master.rombel;
    PN.modal('<div class="modal-kepala"><h2>' + (p ? 'Ubah peserta' : 'Tambah peserta') + '</h2></div><form class="modal-isi" id="up-form"><div class="grid-form">' +
      '<label class="field lebar-penuh"><span class="label">Nama</span><input class="input" name="nama" required value="' + esc(p ? p.nama : '') + '"></label>' +
      '<label class="field"><span class="label">NIS</span><input class="input" name="nis" value="' + esc(p ? p.nis : '') + '"></label>' +
      '<label class="field"><span class="label">NISN</span><input class="input" name="nisn" inputmode="numeric" value="' + esc(p ? p.nisn : '') + '"></label>' +
      '<label class="field"><span class="label">Jenis kelamin</span><select class="input" name="jk"><option value="">-</option><option' + (p && p.jk === 'L' ? ' selected' : '') + '>L</option><option' + (p && p.jk === 'P' ? ' selected' : '') + '>P</option></select></label>' +
      '<label class="field"><span class="label">Rombel</span><input class="input" name="rombel" list="up-rombel" value="' + esc(p ? p.rombel : A.rombel) + '"><datalist id="up-rombel">' + rombel.map(function (r) { return '<option value="' + esc(r.nama) + '">'; }).join('') + '</datalist></label>' +
      (p ? '<label class="field"><span class="label">Username</span><input class="input mono" name="username" value="' + esc(p.username) + '"></label>' : '') +
      '</div>' + (p ? '<p class="kecil muted">Password kartu: <b class="mono">' + esc(p.password || '') + '</b> · ganti lewat Reset password.</p>' : '') + '</form>' +
      '<div class="modal-kaki">' + (p ? '<button class="btn btn-ghost" data-buka="' + esc(p.username) + '">Buka kunci login</button>' : '') + '<button class="btn btn-secondary" data-batal>Batal</button><button class="btn btn-primary" data-ok>Simpan</button></div>');
    $('modal-isi').onclick = function (e) {
      if (e.target.closest('[data-batal]')) { PN.tutupModal(); return; }
      var bk = e.target.closest('[data-buka]');
      if (bk) { PN.panggil('bukaKunci', { jenis: 's', username: bk.getAttribute('data-buka') }).then(function (r) { PN.toast(r.ok ? 'Kunci login dibuka.' : r.pesan, r.ok ? 'ok' : 'danger'); }); return; }
      if (!e.target.closest('[data-ok]')) return;
      var f = new FormData($('up-form')), o = { id: p ? p.id : '' };
      f.forEach(function (v, k) { o[k] = String(v).trim(); });
      if (!o.nama) { PN.toast('Nama wajib diisi.', 'warn'); return; }
      PN.panggil('simpanPeserta', { baris: [o] }).then(function (r) {
        if (!r.ok) { PN.toast(r.pesan, 'danger'); return; }
        PN.tutupModal();
        if (r.data.baru.length) PN.toast('Peserta ditambahkan: ' + r.data.baru[0].username + ' / ' + r.data.baru[0].password, 'ok', 8000); else PN.toast('Data peserta diperbarui.', 'ok');
        muatSekolah(true).then(renderPeserta);
      });
    };
  }

  /** Impor Excel Dapodik (F-31): baris judul dicari otomatis, kolom dicocokkan dengan nama, data ganda ditandai. */
  function imporPeserta() {
    PN.modal('<div class="modal-kepala"><h2>Impor peserta dari Excel Dapodik</h2><p>Unduh daftar peserta didik dari Dapodik (Excel), lalu pilih filenya di sini. Kolom yang dibaca: Nama, NIPD/NIS, NISN, JK, Rombel.</p></div>' +
      '<div class="modal-isi"><label class="zona-unggah" id="ip-zona">' + ikon('upload') + '<b>Pilih file .xlsx atau .csv</b><span class="muted">File .xls lama: buka di Excel lalu Simpan Sebagai .xlsx</span><input type="file" id="ip-file" hidden accept=".xlsx,.csv"></label>' +
      '<p class="kecil" style="margin-top:10px">Tidak memakai file Dapodik? <button type="button" class="tautan" id="ip-template">Unduh template peserta</button>, isi di Excel, lalu pilih filenya di sini.</p><div id="ip-hasil" style="margin-top:14px"></div></div>' +
      '<div class="modal-kaki"><button class="btn btn-secondary" data-batal>Batal</button><button class="btn btn-primary" data-ok disabled>Impor</button></div>', 'penuh');
    var baris = null;
    $('ip-template').onclick = function () {
      API.muatSkrip('./js/xlsx.js').then(function () {
        return XLSX.tulis([{ nama: 'Peserta', lebar: [6, 34, 14, 14, 6, 12], baris: [['No', 'Nama', 'NIS', 'NISN', 'JK', 'Rombel'], [1, 'Contoh Nama Siswa', '2025001', '0123456789', 'L', 'VII A'], [2, 'Contoh Nama Siswi', '2025002', '0123456790', 'P', 'VII A']] },
          { nama: 'Petunjuk', kepala: false, lebar: [100], baris: [['Satu baris satu siswa. Hapus dua baris contoh sebelum mengisi.'], ['NIS dipakai sebagai username siswa. NISN dipakai untuk ekspor e-Rapor.'], ['JK diisi L atau P. Rombel ditulis sama persis dengan nama rombel di aplikasi (mis. VII A).'], ['Password kartu dibuat otomatis saat impor; cetak di menu Cetak Dokumen.']] }]);
      }).then(function (b) { API.unduh(b, 'Template_Peserta_DigitalCBT.xlsx'); });
    };
    $('ip-file').onchange = function () {
      var f = this.files[0]; if (!f) return;
      $('ip-hasil').innerHTML = '<div class="kerangka-muat"></div>';
      API.muatSkrip('./js/xlsx.js').then(function () { return XLSX.baca(f); }).then(function (sh) {
        var v = sh[0].baris, hi = -1, c = {};
        for (var i = 0; i < Math.min(v.length, 20); i++) {
          if (XLSX.cariKolom(v[i], ['Nama', 'Nama Peserta Didik', 'Nama Siswa']) > -1 && (XLSX.cariKolom(v[i], ['NISN']) > -1 || XLSX.cariKolom(v[i], ['NIPD', 'NIS']) > -1)) { hi = i; break; }
        }
        if (hi < 0) throw new Error('Baris judul kolom (Nama, NISN/NIPD) tidak ditemukan di 20 baris pertama.');
        var h = v[hi];
        c.nama = XLSX.cariKolom(h, ['Nama', 'Nama Peserta Didik', 'Nama Siswa']); c.nisn = XLSX.cariKolom(h, ['NISN']);
        c.nis = XLSX.cariKolom(h, ['NIPD', 'NIS', 'No Induk', 'Nomor Induk']); c.jk = XLSX.cariKolom(h, ['JK', 'L/P', 'Jenis Kelamin']);
        c.rombel = XLSX.cariKolom(h, ['Rombel', 'Rombel Saat Ini', 'Rombongan Belajar', 'Kelas']);
        baris = v.slice(hi + 1).filter(function (r) { return String(r[c.nama] || '').trim(); }).map(function (r) {
          var jk = String(r[c.jk] || '').trim().toUpperCase();
          return { nama: String(r[c.nama]).trim(), nisn: c.nisn > -1 ? String(r[c.nisn] || '').replace(/\D/g, '') : '', nis: c.nis > -1 ? String(r[c.nis] || '').trim() : '',
            jk: /^L|LAKI/.test(jk) ? 'L' : /^P|PEREMPUAN/.test(jk) ? 'P' : '', rombel: c.rombel > -1 ? String(r[c.rombel] || '').trim() : '' };
        });
        if (!baris.length) throw new Error('Tidak ada baris peserta.');
        var ada = {}; A.ds.peserta.forEach(function (p) { if (p.nisn) ada['n' + p.nisn] = 1; if (p.nis) ada['s' + p.nis] = 1; });
        var dilihat = {}, ganda = 0, lama = 0, tanpaNisn = 0, tanpaRombel = 0;
        baris.forEach(function (b) {
          var k = b.nisn || b.nis || b.nama + '|' + b.rombel;
          if (dilihat[k]) { b.ganda = true; ganda++; } dilihat[k] = 1;
          if ((b.nisn && ada['n' + b.nisn]) || (b.nis && ada['s' + b.nis])) { b.lama = true; lama++; }
          if (!b.nisn) tanpaNisn++; if (!b.rombel) tanpaRombel++;
        });
        $('ip-hasil').innerHTML = '<div class="ringkas-impor"><div><b>' + baris.length + '</b><span>baris terbaca</span></div><div><b>' + (baris.length - lama - ganda) + '</b><span>peserta baru</span></div>' +
          '<div><b>' + lama + '</b><span>sudah ada (diperbarui)</span></div><div class="' + (ganda ? 'kuning' : '') + '"><b>' + ganda + '</b><span>ganda di file (dilewati)</span></div>' +
          '<div class="' + (tanpaNisn ? 'kuning' : '') + '"><b>' + tanpaNisn + '</b><span>tanpa NISN</span></div></div>' +
          (tanpaRombel ? '<label class="field"><span class="label">' + tanpaRombel + ' baris tanpa rombel. Isi rombelnya:</span><input class="input" id="ip-rombel" placeholder="mis. VIII A"></label>' : '') +
          '<div class="tabel-gulir"><table class="tabel tabel-ringkas"><thead><tr><th>Nama</th><th>NIS</th><th>NISN</th><th>JK</th><th>Rombel</th><th></th></tr></thead><tbody>' +
          baris.slice(0, 60).map(function (b) { return '<tr><td>' + esc(b.nama) + '</td><td class="mono">' + esc(b.nis) + '</td><td class="mono">' + esc(b.nisn) + '</td><td>' + esc(b.jk) + '</td><td>' + esc(b.rombel) + '</td><td>' + (b.ganda ? '<span class="pill pill-warn">ganda</span>' : b.lama ? '<span class="pill pill-info">diperbarui</span>' : '<span class="pill pill-ok">baru</span>') + '</td></tr>'; }).join('') +
          '</tbody></table></div>' + (baris.length > 60 ? '<p class="kecil muted">… dan ' + (baris.length - 60) + ' baris lain.</p>' : '');
        $('modal-isi').querySelector('[data-ok]').disabled = false;
        $('modal-isi').querySelector('[data-ok]').textContent = 'Impor ' + (baris.length - ganda) + ' peserta';
      }).catch(function (e) { $('ip-hasil').innerHTML = '<div class="alert alert-danger">' + ikon('alert') + '<span>' + esc(e.message) + '</span></div>'; });
    };
    $('modal-isi').onclick = function (e) {
      if (e.target.closest('[data-batal]')) { PN.tutupModal(); return; }
      var ok = e.target.closest('[data-ok]'); if (!ok || !baris) return;
      var isiRombel = $('ip-rombel') ? $('ip-rombel').value.trim() : '';
      if ($('ip-rombel') && !isiRombel) { PN.toast('Isi rombel untuk baris yang belum punya rombel.', 'warn'); return; }
      ok.disabled = true; ok.innerHTML = '<span class="putar"></span>Mengimpor…';
      PN.panggil('imporPeserta', { baris: baris.filter(function (b) { return !b.ganda; }).map(function (b) { return { nama: b.nama, nis: b.nis, nisn: b.nisn, jk: b.jk, rombel: b.rombel || isiRombel }; }) }, { timeout: 120000 }).then(function (r) {
        if (!r.ok) { ok.disabled = false; ok.textContent = 'Impor'; PN.toast(r.pesan, 'danger', 7000); return; }
        PN.tutupModal();
        PN.toast(r.data.baru + ' peserta baru, ' + r.data.diperbarui + ' diperbarui' + (r.data.rombel_baru ? ', ' + r.data.rombel_baru + ' rombel baru' : '') + '.', 'ok', 7000);
        PN.segarkanBoot();
        muatSekolah(true).then(function () { halamanPeserta(); });
      });
    };
  }

  /** Kartu peserta siap cetak: 8 kartu per A4 dengan garis potong (F-21). */
  function cetakKartu(daftar, rombel, opsi) {
    opsi = opsi || {};
    var s = (A.ds && A.ds._sekolah) || null;
    var jalan = s ? Promise.resolve(s) : PN.panggil('dokumen', { jenis: 'kartu', rombel: ['__tidak_ada__'] }).then(function (r) { if (!r.ok) throw new Error(r.pesan); return r.data.sekolah; });
    jalan.then(function (sek) {
      if (A.ds) A.ds._sekolah = sek;
      var logo = gambarSah(sek.logo) ? sek.logo : gambarSah(sek.logo_kiri) ? sek.logo_kiri : '';
      var per = 8, hal = [];
      for (var i = 0; i < daftar.length; i += per) hal.push(daftar.slice(i, i + per));
      var html = hal.map(function (g) {
        return '<div class="halaman hal-kartu"><div class="kartu-grid">' + g.map(function (p) {
          return '<div class="kartu-sel"><div class="kartu' + (opsi.foto ? ' berfoto' : '') + '"><div class="kartu-kepala">' + (logo ? '<img src="' + esc(logo) + '" alt="">' : '') +
            '<div><b>KARTU PESERTA UJIAN (CBT)</b><span>' + esc(String(sek.nama || '').toUpperCase()) + '</span><span>TAHUN PELAJARAN ' + esc(sek.tahun || '') + '</span></div></div>' +
            '<div class="kartu-badan"><table class="tanpa-garis"><tr><td>Nama</td><td>:</td><td><b>' + esc(p.nama) + '</b></td></tr>' +
            '<tr><td>NIS / NISN</td><td>:</td><td>' + esc(p.nis || '-') + ' / ' + esc(p.nisn || '-') + '</td></tr><tr><td>Kelas</td><td>:</td><td>' + esc(p.rombel) + '</td></tr>' +
            '<tr><td>Username</td><td>:</td><td><span class="akun">' + esc(p.username) + '</span></td></tr><tr><td>Password</td><td>:</td><td><span class="akun">' + esc(p.password) + '</span></td></tr></table>' +
            '</div>' +
            '<div class="kartu-kaki' + (opsi.foto ? ' berfoto' : '') + '">' + (opsi.foto ? '<div class="kotak-foto">Foto<br>2 × 3</div>' : '') + '<div class="catatan">Berlaku untuk semua ujian tahun pelajaran ini. Token ruang dibacakan pengawas.</div>' +
            '<div class="ttd-kartu">' + esc(tempatTtd(sek)) + ', ' + tanggalId() + '<br>Kepala Sekolah,<div class="ruang-ttd"></div><b>' + esc(sek.kepsek || '………………………') + '</b><br>NIP. ' + esc(sek.nip_kepsek || '…………………') + '</div></div></div></div>';
        }).join('') + '</div></div>';
      }).join('');
      PN.cetak(html, 'Kartu Peserta Ujian');
      if (rombel && rombel.length) PN.panggil('tandaiKartu', { rombel: rombel });
    }).catch(function (e) { PN.toast(e.message, 'danger'); });
  }

  // =========================================================================
  // W-23 Guru & data sekolah (tab: pengguna, rombel, mapel, ruang, pengampu)
  // =========================================================================
  function halamanStaf(bagian) {
    var tab = bagian[0] || 'pengguna';
    PN.judul('Guru & Data Sekolah');
    var tabs = [['pengguna', 'Guru & Staf'], ['pengampu', 'Pengampu'], ['rombel', 'Rombel'], ['mapel', 'Mapel'], ['ruang', 'Ruang']];
    PN.konten().innerHTML = PN.bannerMode() + '<nav class="tab-bar">' + tabs.map(function (t) { return '<a href="#/staf/' + t[0] + '" class="' + (tab === t[0] ? 'aktif' : '') + '">' + t[1] + '</a>'; }).join('') + '</nav><div id="st-isi"><div class="kerangka-muat"></div></div>';
    muatSekolah(true).then(function () {
      if (tab === 'pengguna') tabPengguna();
      else if (tab === 'pengampu') tabPengampu();
      else tabMaster(tab);
    }, galatHalaman);
  }

  function tabPengguna() {
    var ds = A.ds, el = $('st-isi');
    var label = PN.LABEL_PERAN;
    el.innerHTML = '<div class="kepala-bagian"><div><h2>Akun guru, kepala sekolah, dan admin</h2><p>Password sementara tampil sekali dan wajib diganti saat login pertama. Peran pengawas ditetapkan per sesi di Jadwal.</p></div>' +
      '<div class="baris-aksi"><button class="btn btn-secondary" id="pg-template">' + ikon('download', 'ic-sm') + 'Template guru</button><button class="btn btn-secondary" id="pg-cetak">' + ikon('printer', 'ic-sm') + 'Cetak daftar</button>' +
      '<button class="btn btn-secondary" id="pg-tambah">' + ikon('plus', 'ic-sm') + 'Tambah akun</button>' +
      '<button class="btn btn-primary" id="pg-impor">' + ikon('upload', 'ic-sm') + 'Impor guru</button></div></div>' +
      '<section class="kartu-blok"><div id="pg-massal" class="bilah-saring" hidden></div><table class="tabel tabel-ringkas tabel-responsif tabel-staf"><thead><tr><th><input type="checkbox" class="kotak-cek" id="pg-semua" aria-label="Pilih semua akun"></th><th>Nama</th><th>Username</th><th>Peran</th><th>Status</th><th>Login terakhir</th><th></th></tr></thead><tbody>' +
      ds.pengguna.sort(function (a, b) { return a.nama.localeCompare(b.nama); }).map(function (u) {
        var saya = u.id === PN.P.pengguna.id;
        return '<tr class="' + (A.pilihStaf[u.id] ? 'pilih' : '') + '"><td class="sel-cek"><input type="checkbox" class="kotak-cek" data-cek-staf="' + esc(u.id) + '"' + (A.pilihStaf[u.id] ? ' checked' : '') + (saya ? ' disabled title="Akun Anda sendiri"' : '') + ' aria-label="Pilih ' + esc(u.nama) + '"></td>' +
          '<td class="utama-sel"><b>' + esc(u.nama) + '</b><span class="sub">' + (u.nip ? 'NIP ' + esc(u.nip) : '') + '</span></td><td data-l="Username" class="mono">' + esc(u.username) + '</td>' +
          '<td data-l="Peran">' + u.peran.map(function (p) { return '<span class="chip">' + esc(label[p] || p) + '</span>'; }).join(' ') + '</td>' +
          '<td>' + (u.status === 'nonaktif' ? '<span class="pill pill-idle">Nonaktif</span>' : u.terkunci ? '<span class="pill pill-danger">' + ikon('lock') + 'Terkunci</span>' : u.harus_ganti ? '<span class="pill pill-warn">Belum ganti password</span>' : '<span class="pill pill-ok">Aktif</span>') + '</td>' +
          '<td data-l="Login">' + (u.login_terakhir ? PN.tanggalJam(u.login_terakhir) : '-') + '</td>' +
          '<td class="aksi"><button class="btn btn-secondary btn-sm" data-ubah="' + esc(u.id) + '">Ubah</button> <button class="btn btn-secondary btn-sm" data-reset="' + esc(u.id) + '">Reset password</button>' +
          (u.terkunci ? ' <button class="btn btn-ghost btn-sm" data-buka="' + esc(u.username) + '">Buka kunci</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></section>';
    $('pg-tambah').onclick = function () { ubahPengguna(null); };
    $('pg-impor').onclick = imporGuru;
    $('pg-cetak').onclick = function () { cetakDaftarGuru({}); };
    el.querySelector('table').onchange = function (e) {
      if (e.target.id === 'pg-semua') {
        ds.pengguna.forEach(function (u) { if (u.id === PN.P.pengguna.id) return; if (e.target.checked) A.pilihStaf[u.id] = 1; else delete A.pilihStaf[u.id]; });
        tabPengguna(); return;
      }
      var c = e.target.closest('[data-cek-staf]'); if (!c) return;
      if (c.checked) A.pilihStaf[c.getAttribute('data-cek-staf')] = 1; else delete A.pilihStaf[c.getAttribute('data-cek-staf')];
      c.closest('tr').classList.toggle('pilih', c.checked); renderMassalStaf();
    };
    var bisaPilih = ds.pengguna.filter(function (u) { return u.id !== PN.P.pengguna.id; }), nPilih = bisaPilih.filter(function (u) { return A.pilihStaf[u.id]; }).length;
    $('pg-semua').checked = nPilih > 0 && nPilih === bisaPilih.length;
    $('pg-semua').indeterminate = nPilih > 0 && nPilih < bisaPilih.length;
    renderMassalStaf();
    $('pg-template').onclick = function () {
      API.muatSkrip('./js/xlsx.js').then(function () {
        return XLSX.tulis([{ nama: 'Guru', lebar: [32, 22, 18, 16, 24], baris: [['Nama', 'NIP', 'Peran', 'Mapel', 'Rombel'],
          ['Rina Susanti, S.Pd.', '198001012005012001', 'Guru', 'IPS', 'VIII A, VIII B'], ['Budi Hartono', '', 'Guru', 'MTK', 'VII A'], ['Nama Kepala Sekolah', '', 'Kepala sekolah', '', '']] },
          { nama: 'Petunjuk', kepala: false, lebar: [110], baris: [['Peran: Guru, Kepala sekolah, atau Admin (boleh lebih dari satu, pisahkan koma).'], ['Mapel diisi KODE mapel (lihat tab Mapel). Rombel diisi nama rombel, boleh lebih dari satu dipisah koma.'],
            ['Guru yang mengampu mapel berbeda di rombel berbeda ditulis dalam beberapa baris.'], ['Username diusulkan dari nama; password sementara tampil sekali setelah impor.']] }]);
      }).then(function (b) { API.unduh(b, 'Template_Guru_DigitalCBT.xlsx'); });
    };
    el.querySelector('table').onclick = function (e) {
      var b = e.target.closest('[data-ubah],[data-reset],[data-buka]'); if (!b) return;
      if (b.hasAttribute('data-ubah')) { ubahPengguna(ds.pengguna.filter(function (u) { return u.id === b.getAttribute('data-ubah'); })[0]); return; }
      if (b.hasAttribute('data-buka')) { PN.panggil('bukaKunci', { jenis: 't', username: b.getAttribute('data-buka') }).then(function (r) { PN.toast(r.ok ? 'Kunci login dibuka.' : r.pesan, r.ok ? 'ok' : 'danger'); if (r.ok) muatSekolah(true).then(tabPengguna); }); return; }
      var u = ds.pengguna.filter(function (x) { return x.id === b.getAttribute('data-reset'); })[0];
      PN.konfirmasi('Reset password ' + u.nama + '?', '<p>Password sementara baru dibuat dan semua sesi login akun ini berakhir.</p>', 'Reset password', true).then(function (ya) {
        if (!ya) return;
        PN.panggil('resetSandiStaf', { id: u.id }).then(function (r) { if (!r.ok) { PN.toast(r.pesan, 'danger'); return; } tampilAkunBaru([{ nama: u.nama, username: r.data.username, sandi: r.data.sandi }]); });
      });
    };
  }

  function tampilAkunBaru(akun) {
    var teks = akun.map(function (a) { return a.nama + '\t' + a.username + '\t' + a.sandi; }).join('\n');
    PN.modal('<div class="modal-kepala"><h2>Password sementara</h2><p>Hanya tampil sekali. Serahkan kepada pemilik akun; wajib diganti saat login pertama.</p></div><div class="modal-isi"><table class="tabel tabel-ringkas"><thead><tr><th>Nama</th><th>Username</th><th>Password sementara</th></tr></thead><tbody>' +
      akun.map(function (a) { return '<tr><td>' + esc(a.nama) + '</td><td class="mono">' + esc(a.username) + '</td><td class="mono"><b>' + esc(a.sandi) + '</b></td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="modal-kaki"><button class="btn btn-secondary" data-salin>' + ikon('copy', 'ic-sm') + 'Salin</button><button class="btn btn-secondary" data-cetak>' + ikon('printer', 'ic-sm') + 'Cetak slip akun</button><button class="btn btn-primary" data-tutup>Selesai</button></div>', 'lebar');
    $('modal-isi').onclick = function (e) {
      if (e.target.closest('[data-salin]') && navigator.clipboard) navigator.clipboard.writeText(teks).then(function () { PN.toast('Disalin.', 'ok'); });
      if (e.target.closest('[data-cetak]')) cetakSlipAkun(akun);
      if (e.target.closest('[data-tutup]')) { PN.tutupModal(); muatSekolah(true).then(tabPengguna); }
    };
  }

  // ---- v1.2.2: aksi massal akun staf, cetak daftar guru, slip akun ----
  function renderMassalStaf() {
    var el = $('pg-massal'); if (!el) return;
    var ids = Object.keys(A.pilihStaf);
    el.hidden = !ids.length;
    el.innerHTML = '<b>' + ids.length + ' akun dipilih</b><span class="spasi"></span>' +
      '<button class="btn btn-secondary btn-sm" data-ms="nonaktif">Nonaktifkan</button><button class="btn btn-secondary btn-sm" data-ms="aktif">Aktifkan</button>' +
      '<button class="btn btn-secondary btn-sm" data-ms="cetak">' + ikon('printer', 'ic-sm') + 'Cetak daftar</button>' +
      '<button class="btn btn-danger-outline btn-sm" data-ms="hapus" title="Hanya akun yang belum punya soal, paket, tugas pengawas, atau koreksi esai">' + ikon('trash', 'ic-sm') + 'Hapus permanen</button>' +
      '<button class="btn btn-ghost btn-sm" data-ms="batal">Batal</button>';
    el.onclick = function (e) {
      var b = e.target.closest('[data-ms]'); if (!b) return;
      var m = b.getAttribute('data-ms');
      if (m === 'batal') { A.pilihStaf = {}; tabPengguna(); return; }
      if (m === 'cetak') { cetakDaftarGuru({ ids: A.pilihStaf, nonaktif: true }); return; }
      if (m === 'hapus') { hapusStaf(ids, b); return; }
      ubahStatusStaf(ids, m, b);
    };
  }

  function ubahStatusStaf(ids, status, tombol) {
    if (tombol) tombol.disabled = true;
    PN.panggil('statusPengguna', { ids: ids, status: status }).then(function (r) {
      if (tombol) tombol.disabled = false;
      if (!r.ok) { PN.toast(r.pesan, 'danger', 6000); return; }
      PN.toast(r.data.n ? r.data.n + ' akun di' + (status === 'aktif' ? 'aktifkan.' : 'nonaktifkan.') : 'Status akun sudah sesuai.', 'ok');
      if (r.data.pengawas && r.data.pengawas.length) PN.toast(r.data.pengawas.join(', ') + ' masih ditugaskan sebagai pengawas sesi yang belum selesai. Ganti pengawasnya di Jadwal Ujian.', 'warn', 10000);
      A.pilihStaf = {}; PN.segarkanBoot(); muatSekolah(true).then(tabPengguna);
    });
  }

  /** Hapus permanen akun: server memeriksa jejak dulu, lalu admin mengonfirmasi akun yang bisa dihapus. */
  function hapusStaf(ids, tombol) {
    tombol.disabled = true;
    PN.panggil('hapusPengguna', { ids: ids, periksa: true }).then(function (r) {
      tombol.disabled = false;
      if (!r.ok) { PN.toast(r.pesan, 'danger', 6000); return; }
      var bisa = r.data.bisa, tidak = r.data.tidak;
      var htmlTidak = tidak.length ? '<p style="margin:12px 0 4px"><b>Tidak bisa dihapus (' + tidak.length + ')</b>, karena sudah punya jejak di aplikasi. Nonaktifkan saja agar tidak bisa login, sementara namanya tetap tercantum di bank soal, berita acara, dan arsip:</p>' +
        '<ul class="daftar-alasan">' + tidak.map(function (x) { return '<li><b>' + esc(x.nama) + '</b> — ' + esc(x.alasan) + (x.nonaktif ? ' <span class="pill pill-idle">sudah nonaktif</span>' : '') + '</li>'; }).join('') + '</ul>' : '';
      var nonaktifkan = tidak.filter(function (x) { return !x.nonaktif && x.alasan !== 'akun Anda sendiri'; });
      if (!bisa.length) {
        PN.modal('<div class="modal-kepala"><h2 style="font-size:19px">Tidak ada akun yang bisa dihapus</h2></div><div class="modal-isi">' + htmlTidak + '</div>' +
          '<div class="modal-kaki"><button type="button" class="btn btn-secondary" data-tutup>Tutup</button>' +
          (nonaktifkan.length ? '<button type="button" class="btn btn-primary" data-nonaktif>Nonaktifkan ' + nonaktifkan.length + ' akun</button>' : '') + '</div>');
        $('modal-isi').onclick = function (e) {
          if (e.target.closest('[data-tutup]')) PN.tutupModal();
          if (e.target.closest('[data-nonaktif]')) { PN.tutupModal(); ubahStatusStaf(nonaktifkan.map(function (x) { return x.id; }), 'nonaktif'); }
        };
        return;
      }
      PN.konfirmasi('Hapus permanen ' + bisa.length + ' akun?', '<p>Akun berikut belum pernah dipakai untuk membuat soal, menyusun paket, mengawas, atau menilai esai. Akun dan data pengampunya dihapus dan tidak bisa dikembalikan dari aplikasi.</p>' +
        '<ul class="daftar-alasan">' + bisa.map(function (x) { return '<li><b>' + esc(x.nama) + '</b></li>'; }).join('') + '</ul>' + htmlTidak, 'Hapus ' + bisa.length + ' akun', true).then(function (ya) {
        if (!ya) return;
        PN.panggil('hapusPengguna', { ids: bisa.map(function (x) { return x.id; }) }).then(function (r2) {
          if (!r2.ok) { PN.toast(r2.pesan, 'danger', 6000); return; }
          PN.toast(r2.data.n + ' akun dihapus permanen' + (r2.data.pengampu ? ' beserta ' + r2.data.pengampu + ' data pengampu.' : '.'), 'ok', 6000);
          A.pilihStaf = {}; PN.segarkanBoot(); muatSekolah(true).then(tabPengguna);
        });
      });
    });
  }

  /** Identitas sekolah untuk dokumen cetak, diambil sekali per data sekolah yang dimuat. */
  function sekolahDok() {
    if (A.ds && A.ds._sekolah) return Promise.resolve(A.ds._sekolah);
    return PN.panggil('dokumen', { jenis: 'kartu', rombel: ['__tidak_ada__'] }).then(function (r) {
      if (!r.ok) throw new Error(r.pesan);
      if (A.ds) A.ds._sekolah = r.data.sekolah;
      return r.data.sekolah;
    });
  }

  /**
   * Daftar Guru dan Staf berkop sekolah: nama, NIP, peran, mapel & rombel yang diampu, tanda tangan kepala sekolah.
   * opsi: { ids: {id: 1} (hanya akun terpilih), nonaktif: true (ikut akun nonaktif), username: true (kolom username) }
   */
  function cetakDaftarGuru(opsi) {
    opsi = opsi || {};
    muatSekolah().then(function (ds) { return sekolahDok().then(function (sek) { return [ds, sek]; }); }).then(function (x) {
      var ds = x[0], sek = x[1], label = PN.LABEL_PERAN, mapel = {}, rombel = {}, ampu = {};
      ds.master.mapel.forEach(function (m) { mapel[m.id] = m.nama || m.kode || m.id; });
      ds.master.rombel.forEach(function (r) { rombel[r.id] = r.nama; });
      ds.master.pengampu.forEach(function (p) {
        var g = ampu[p.id_guru] = ampu[p.id_guru] || {}, m = mapel[p.id_mapel] || p.id_mapel;
        (g[m] = g[m] || []).push(rombel[p.id_rombel] || p.id_rombel);
      });
      var daftar = ds.pengguna.filter(function (u) {
        return (opsi.ids ? opsi.ids[u.id] : true) && (opsi.nonaktif || u.status !== 'nonaktif');
      }).sort(function (a, b) {
        var ka = a.peran.indexOf('kepsek') > -1 ? 0 : 1, kb = b.peran.indexOf('kepsek') > -1 ? 0 : 1;
        return ka - kb || a.nama.localeCompare(b.nama, 'id');
      });
      if (!daftar.length) { PN.toast('Tidak ada akun untuk dicetak.', 'warn'); return; }
      var adaNonaktif = daftar.some(function (u) { return u.status === 'nonaktif'; });
      var urutRombel = function (a, b) { return a.localeCompare(b, 'id', { numeric: true }); };
      var isi = daftar.map(function (u, i) {
        var g = ampu[u.id] || {}, mp = Object.keys(g).sort(function (a, b) { return a.localeCompare(b, 'id'); });
        return '<tr><td class="tengah">' + (i + 1) + '</td><td><b>' + esc(u.nama) + '</b>' + (u.nip ? '<br><span class="kecil-dok">NIP. ' + esc(u.nip) + '</span>' : '') + '</td>' +
          '<td>' + esc(u.peran.map(function (p) { return label[p] || p; }).join(', ')) + '</td>' +
          '<td>' + (mp.length ? mp.map(function (m) { return '<div><b>' + esc(m) + '</b>: ' + esc(g[m].sort(urutRombel).join(', ')) + '</div>'; }).join('') : '-') + '</td>' +
          (opsi.username ? '<td class="mono-dok">' + esc(u.username) + '</td>' : '') +
          (adaNonaktif ? '<td class="tengah">' + (u.status === 'nonaktif' ? 'Nonaktif' : 'Aktif') + '</td>' : '') + '</tr>';
      }).join('');
      var nGuru = daftar.filter(function (u) { return u.peran.indexOf('guru') > -1; }).length;
      PN.cetak('<div class="halaman" data-satu="0.82">' + kopSekolah(sek) + judulDok('DAFTAR GURU DAN STAF', [sek.tahun ? 'TAHUN PELAJARAN ' + sek.tahun : '']) +
        '<table class="tabel-dok"><thead><tr><th style="width:9mm">No</th><th>Nama / NIP</th><th style="width:30mm">Peran</th><th>Mata Pelajaran dan Rombel yang Diampu</th>' +
        (opsi.username ? '<th style="width:30mm">Username</th>' : '') + (adaNonaktif ? '<th style="width:19mm">Status</th>' : '') + '</tr></thead><tbody>' + isi + '</tbody></table>' +
        '<table class="tanpa-garis rekap-dok"><tr><td>Jumlah</td><td>:</td><td>' + daftar.length + ' orang (' + nGuru + ' guru)</td></tr></table>' +
        ttd([null, { atas: esc(tempatTtd(sek)) + ', ' + tanggalId(), jabatan: 'Kepala Sekolah', nama: sek.kepsek, nip: sek.nip_kepsek }]) + '</div>', 'Daftar Guru dan Staf');
    }).catch(function (e) { PN.toast(e.message, 'danger'); });
  }

  /** Slip akun per orang berisi password sementara, 8 slip per A4 dengan garis potong. */
  function cetakSlipAkun(akun) {
    sekolahDok().catch(function () { return {}; }).then(function (sek) {
      var logo = gambarSah(sek.logo) ? sek.logo : gambarSah(sek.logo_kiri) ? sek.logo_kiri : '', label = PN.LABEL_PERAN;
      var alamat = location.origin + location.pathname.replace(/index\.html$/, '');
      var hal = [];
      for (var i = 0; i < akun.length; i += 8) hal.push(akun.slice(i, i + 8));
      PN.cetak(hal.map(function (g) {
        return '<div class="halaman hal-kartu"><div class="kartu-grid">' + g.map(function (a) {
          return '<div class="kartu-sel"><div class="kartu slip"><div class="kartu-kepala">' + (logo ? '<img src="' + esc(logo) + '" alt="">' : '') +
            '<div><b>AKUN PANEL STAF · DIGITAL CBT</b><span>' + esc(String(sek.nama || '').toUpperCase()) + '</span></div></div>' +
            '<div class="kartu-badan"><table class="tanpa-garis"><tr><td>Nama</td><td>:</td><td><b>' + esc(a.nama) + '</b></td></tr>' +
            (a.peran && a.peran.length ? '<tr><td>Peran</td><td>:</td><td>' + esc(a.peran.map(function (p) { return label[p] || p; }).join(', ')) + '</td></tr>' : '') +
            '<tr><td>Username</td><td>:</td><td><span class="akun">' + esc(a.username) + '</span></td></tr>' +
            '<tr><td>Password</td><td>:</td><td><span class="akun">' + esc(a.sandi) + '</span> (sementara)</td></tr></table>' +
            '<ol class="slip-langkah"><li>Buka <b>' + esc(alamat) + '</b></li><li>Pilih <b>Guru &amp; Staf</b>, lalu masuk dengan username dan password di atas.</li><li>Buat password baru. Password sementara ini tidak berlaku lagi setelah diganti.</li></ol></div>' +
            '<div class="slip-kaki">Rahasiakan slip ini dan jangan berikan password kepada siapa pun.</div></div></div>';
        }).join('') + '</div></div>';
      }).join(''), 'Slip Akun Staf');
    });
  }

  function ubahPengguna(u) {
    var peran = u ? u.peran : ['guru'];
    PN.modal('<div class="modal-kepala"><h2>' + (u ? 'Ubah akun' : 'Tambah akun') + '</h2></div><form class="modal-isi" id="pg-form"><div class="grid-form">' +
      '<label class="field lebar-penuh"><span class="label">Nama lengkap</span><input class="input" name="nama" value="' + esc(u ? u.nama : '') + '"></label>' +
      '<label class="field"><span class="label">NIP</span><input class="input" name="nip" value="' + esc(u ? u.nip : '') + '"></label>' +
      '<label class="field"><span class="label">Username</span><input class="input mono" name="username" value="' + esc(u ? u.username : '') + '" placeholder="otomatis dari nama"></label>' +
      '<div class="field lebar-penuh"><span class="label">Peran</span><div class="baris-aksi">' + ['guru', 'kepsek', 'admin'].map(function (p) { return '<label class="sakelar"><input type="checkbox" name="peran" value="' + p + '"' + (peran.indexOf(p) > -1 ? ' checked' : '') + '><i></i>' + PN.LABEL_PERAN[p] + '</label>'; }).join('') + '</div></div>' +
      (u ? '<label class="field"><span class="label">Status</span><select class="input" name="status"><option value="aktif">Aktif</option><option value="nonaktif"' + (u.status === 'nonaktif' ? ' selected' : '') + '>Nonaktif</option></select></label>' : '') +
      '</div></form><div class="modal-kaki"><button class="btn btn-secondary" data-batal>Batal</button><button class="btn btn-primary" data-ok>Simpan</button></div>');
    $('modal-isi').onclick = function (e) {
      if (e.target.closest('[data-batal]')) { PN.tutupModal(); return; }
      if (!e.target.closest('[data-ok]')) return;
      var f = $('pg-form'), d = { id: u ? u.id : '', nama: f.nama.value.trim(), nip: f.nip.value.trim(), username: f.username.value.trim(),
        peran: Array.prototype.filter.call(f.querySelectorAll('[name="peran"]'), function (x) { return x.checked; }).map(function (x) { return x.value; }), status: f.status ? f.status.value : 'aktif' };
      PN.panggil('simpanPengguna', d).then(function (r) {
        if (!r.ok) { PN.toast(r.pesan, 'danger'); return; }
        PN.tutupModal();
        if (r.data.sandi) tampilAkunBaru([{ nama: d.nama, username: r.data.username, sandi: r.data.sandi }]);
        else { PN.toast('Akun diperbarui.', 'ok'); muatSekolah(true).then(tabPengguna); }
      });
    };
  }

  function imporGuru() {
    PN.modal('<div class="modal-kepala"><h2>Impor guru &amp; pengampu</h2><p>Kolom: Nama, NIP, Peran, Mapel (kode), Rombel. Mapel dan rombel harus sudah ada di tab Mapel dan Rombel.</p></div>' +
      '<div class="modal-isi"><label class="zona-unggah">' + ikon('upload') + '<b>Pilih file .xlsx atau .csv</b><input type="file" id="ig-file" hidden accept=".xlsx,.csv"></label><div id="ig-hasil" style="margin-top:14px"></div></div>' +
      '<div class="modal-kaki"><button class="btn btn-secondary" data-batal>Batal</button><button class="btn btn-primary" data-ok disabled>Impor</button></div>', 'lebar');
    var baris = null;
    $('ig-file').onchange = function () {
      var f = this.files[0]; if (!f) return;
      API.muatSkrip('./js/xlsx.js').then(function () { return XLSX.baca(f); }).then(function (sh) {
        var v = sh[0].baris, h = v[0] || [];
        var c = { nama: XLSX.cariKolom(h, ['Nama']), nip: XLSX.cariKolom(h, ['NIP']), peran: XLSX.cariKolom(h, ['Peran']), mapel: XLSX.cariKolom(h, ['Mapel', 'Kode Mapel']), rombel: XLSX.cariKolom(h, ['Rombel', 'Kelas']) };
        if (c.nama < 0) throw new Error('Kolom Nama tidak ditemukan. Gunakan template guru.');
        baris = v.slice(1).filter(function (r) { return String(r[c.nama] || '').trim(); }).map(function (r) {
          var g = function (k) { return c[k] > -1 ? String(r[c[k]] || '').trim() : ''; };
          return { nama: g('nama'), nip: g('nip'), peran: g('peran') || 'Guru', mapel: g('mapel'), rombel: g('rombel') };
        });
        $('ig-hasil').innerHTML = '<p><b>' + baris.length + '</b> baris terbaca.</p><div class="tabel-gulir"><table class="tabel tabel-ringkas"><thead><tr><th>Nama</th><th>Peran</th><th>Mapel</th><th>Rombel</th></tr></thead><tbody>' +
          baris.slice(0, 40).map(function (b) { return '<tr><td>' + esc(b.nama) + '</td><td>' + esc(b.peran) + '</td><td>' + esc(b.mapel) + '</td><td>' + esc(b.rombel) + '</td></tr>'; }).join('') + '</tbody></table></div>';
        $('modal-isi').querySelector('[data-ok]').disabled = !baris.length;
      }).catch(function (e) { $('ig-hasil').innerHTML = '<div class="alert alert-danger">' + ikon('alert') + '<span>' + esc(e.message) + '</span></div>'; });
    };
    $('modal-isi').onclick = function (e) {
      if (e.target.closest('[data-batal]')) { PN.tutupModal(); return; }
      var ok = e.target.closest('[data-ok]'); if (!ok || !baris) return;
      ok.disabled = true; ok.innerHTML = '<span class="putar"></span>Mengimpor…';
      PN.panggil('imporGuru', { baris: baris }, { timeout: 120000 }).then(function (r) {
        if (!r.ok) { ok.disabled = false; ok.textContent = 'Impor'; PN.toast(r.pesan, 'danger', 7000); return; }
        if (r.data.peringatan.length) PN.toast(r.data.peringatan.length + ' peringatan: ' + r.data.peringatan[0], 'warn', 9000);
        PN.segarkanBoot();
        if (r.data.akun.length) tampilAkunBaru(r.data.akun);
        else { PN.tutupModal(); PN.toast(r.data.diperbarui + ' akun diperbarui, ' + r.data.pengampu_baru + ' pengampu baru.', 'ok'); muatSekolah(true).then(tabPengguna); }
      });
    };
  }

  var KOLOM_MASTER = {
    rombel: { tabel: 'Rombel', judul: 'Rombel', kolom: [['nama', 'Nama rombel', 'text'], ['tingkat', 'Tingkat', 'number'], ['wali_kelas', 'Wali kelas', 'text']] },
    mapel: { tabel: 'Mapel', judul: 'Mata pelajaran', kolom: [['kode', 'Kode', 'text'], ['nama', 'Nama mapel', 'text'], ['kelompok', 'Kelompok', 'text'], ['batas_tuntas', 'Batas tuntas', 'number']] },
    ruang: { tabel: 'Ruang', judul: 'Ruang ujian', kolom: [['nama', 'Nama ruang', 'text'], ['kapasitas', 'Kapasitas', 'number'], ['jenis_perangkat', 'Perangkat', 'select:lab=Lab komputer,hp=HP siswa']] }
  };
  function tabMaster(tab) {
    var K = KOLOM_MASTER[tab]; if (!K) return tabPengguna();
    var rows = JSON.parse(JSON.stringify(A.ds.master[tab])), hapus = [], kotor = false;
    var el = $('st-isi');
    function tandai(ya) {
      kotor = ya;
      PN.belumSimpan(ya ? 'Ada perubahan di tab ' + K.judul + ' yang belum disimpan.' : '');
      var s = el.querySelector('[data-simpan]'), t = el.querySelector('.tanda-ubah');
      if (s) s.disabled = !ya;
      if (t) t.hidden = !ya;
    }
    function render() {
      el.innerHTML = '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>' + K.judul + '</h2><p>' + rows.length + ' baris' + (tab === 'mapel' ? ' · batas tuntas dipakai rekap ketuntasan dan usulan remedial' : '') +
        ' · ketik langsung di tabel, lalu tekan <b>Simpan perubahan</b></p></div>' +
        '<div class="baris-aksi"><span class="pill pill-warn tanda-ubah" hidden>' + ikon('edit') + 'Belum disimpan</span>' +
        '<button class="btn btn-secondary" data-tempel>' + ikon('table', 'ic-sm') + 'Tempel dari Excel</button>' +
        '<button class="btn btn-secondary" data-tambah>' + ikon('plus', 'ic-sm') + 'Tambah baris</button><button class="btn btn-primary" data-simpan disabled>Simpan perubahan</button></div></div>' +
        (rows.length ? '' : '<div class="kosong-isi">' + ikon('table') + '<p><b>Belum ada data.</b></p><p>Tekan <b>Tambah baris</b>, atau salin beberapa baris dari Excel lalu tekan <b>Tempel dari Excel</b>.</p></div>') +
        '<div class="tabel-gulir"' + (rows.length ? '' : ' hidden') + '><table class="tabel tabel-ringkas tabel-isian"><thead><tr><th class="no">No</th>' + K.kolom.map(function (k) { return '<th>' + k[1] + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' +
        rows.map(function (r, i) {
          return '<tr' + (r._ubah ? ' class="baris-ubah"' : '') + '><td class="no muted">' + (i + 1) + '</td>' + K.kolom.map(function (k) {
            if (/^select:/.test(k[2])) return '<td><select class="input" data-i="' + i + '" data-k="' + k[0] + '">' + k[2].slice(7).split(',').map(function (o) { var p = o.split('='); return '<option value="' + p[0] + '"' + (r[k[0]] === p[0] ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select></td>';
            return '<td><input class="input" type="' + k[2] + '" data-i="' + i + '" data-k="' + k[0] + '" value="' + esc(r[k[0]] === undefined ? '' : r[k[0]]) + '"' + (k[2] === 'number' ? ' inputmode="numeric"' : '') + '></td>';
          }).join('') + '<td class="aksi"><button class="tombol-ikon bahaya" data-hapus="' + i + '" aria-label="Hapus baris" title="Hapus baris">' + ikon('trash', 'ic-sm') + '</button></td></tr>';
        }).join('') + '</tbody></table></div></section>';
      tandai(kotor);
    }
    function kosongBaru() { var o = { _ubah: 1 }; K.kolom.forEach(function (k) { o[k[0]] = k[0] === 'jenis_perangkat' ? 'lab' : k[0] === 'batas_tuntas' ? 75 : k[0] === 'kapasitas' ? 32 : ''; }); return o; }
    function fokusBaris(i) { var x = el.querySelector('[data-i="' + i + '"]'); if (x) { x.focus(); x.scrollIntoView({ block: 'center' }); } }
    render();
    el.oninput = el.onchange = function (e) {
      var x = e.target; if (!x.hasAttribute('data-i')) return;
      var r = rows[Number(x.getAttribute('data-i'))]; r[x.getAttribute('data-k')] = x.value; r._ubah = 1;
      x.closest('tr').classList.add('baris-ubah');
      tandai(true);
    };
    // Enter di baris terakhir menambah baris baru (seperti mengisi tabel di Excel)
    el.onkeydown = function (e) {
      var x = e.target; if (e.key !== 'Enter' || !x.hasAttribute('data-i')) return;
      e.preventDefault();
      var i = Number(x.getAttribute('data-i'));
      if (i === rows.length - 1) { rows.push(kosongBaru()); render(); fokusBaris(i + 1); tandai(true); }
      else fokusBaris(i + 1);
    };
    el.onclick = function (e) {
      if (e.target.closest('[data-tambah]')) { rows.push(kosongBaru()); render(); fokusBaris(rows.length - 1); tandai(true); return; }
      if (e.target.closest('[data-tempel]')) { tempelExcel(); return; }
      var h = e.target.closest('[data-hapus]');
      if (h) {
        var r = rows[Number(h.getAttribute('data-hapus'))];
        var lanjut = function () { rows.splice(rows.indexOf(r), 1); if (r.id) hapus.push(r.id); render(); tandai(true); };
        if (r.id) PN.konfirmasi('Hapus ' + (r.nama || r.kode || 'baris ini') + '?', '<p>Baris dihapus saat Anda menekan <b>Simpan perubahan</b>.</p>', 'Hapus', true).then(function (ya) { if (ya) lanjut(); });
        else lanjut();
        return;
      }
      var s = e.target.closest('[data-simpan]');
      if (!s) return;
      var kunci = K.kolom[0][0], kosong = rows.filter(function (r) { return r._ubah && !String(r[kunci] || '').trim(); });
      if (kosong.length) {
        // baris baru yang sama sekali kosong dibuang diam-diam; yang terisi sebagian ditandai
        var setengah = kosong.filter(function (r) { return K.kolom.some(function (k) { return k[2] !== 'number' && !/^select/.test(k[2]) && String(r[k[0]] || '').trim(); }); });
        if (setengah.length) { PN.toast('Kolom "' + K.kolom[0][1] + '" wajib diisi di setiap baris.', 'warn', 6000); fokusBaris(rows.indexOf(setengah[0])); return; }
        rows = rows.filter(function (r) { return kosong.indexOf(r) < 0; });
      }
      var dikirim = rows.filter(function (r) { return r._ubah; }).map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { if (k !== '_ubah') o[k] = r[k]; }); return o; });
      if (!dikirim.length && !hapus.length) { tandai(false); render(); return; }
      s.disabled = true; s.innerHTML = '<span class="putar"></span>Menyimpan…';
      PN.panggil('simpanMaster', { tabel: K.tabel, baris: dikirim, hapus: hapus }).then(function (r) {
        if (!r.ok) { s.disabled = false; s.textContent = 'Simpan perubahan'; PN.toast(r.pesan, 'danger', 7000); return; }
        A.ds.master = r.data.master;
        PN.toast(K.judul + ' tersimpan: ' + dikirim.length + ' baris disimpan' + (hapus.length ? ', ' + hapus.length + ' dihapus' : '') + '.', 'ok');
        rows = JSON.parse(JSON.stringify(A.ds.master[tab])); hapus = []; kotor = false;
        var y = window.scrollY; render(); window.scrollTo(0, y);
        PN.segarkanBoot();
      });
    };
    function tempelExcel() {
      PN.modal('<div class="modal-kepala"><h2>Tempel dari Excel</h2><p>Di Excel, blok baris data (tanpa judul kolom) dengan urutan kolom: <b>' + K.kolom.map(function (k) { return k[1]; }).join(' · ') + '</b>. Salin (Ctrl+C), lalu tempel di kotak ini (Ctrl+V).</p></div>' +
        '<div class="modal-isi"><textarea class="input mono" id="tp-isi" rows="8" placeholder="' + esc(contohTempel()) + '"></textarea><div id="tp-pratinjau" class="kecil muted" style="margin-top:8px"></div></div>' +
        '<div class="modal-kaki"><button class="btn btn-secondary" data-batal>Batal</button><button class="btn btn-primary" data-ok disabled>Tambahkan ke tabel</button></div>', 'lebar');
      var hasil = [];
      $('tp-isi').oninput = function () {
        hasil = this.value.split(/\r?\n/).map(function (b) { return b.split('\t'); }).filter(function (c) { return c.join('').trim(); }).map(function (c) {
          var o = kosongBaru();
          K.kolom.forEach(function (k, j) {
            var v = String(c[j] === undefined ? '' : c[j]).trim(); if (!v) return;
            if (k[0] === 'jenis_perangkat') v = /hp|ponsel|android/i.test(v) ? 'hp' : 'lab';
            o[k[0]] = v;
          });
          return o;
        }).filter(function (o) { return String(o[K.kolom[0][0]] || '').trim(); });
        // baris judul yang ikut tersalin dibuang
        if (hasil.length && new RegExp('^' + K.kolom[0][1], 'i').test(hasil[0][K.kolom[0][0]])) hasil.shift();
        $('tp-pratinjau').innerHTML = hasil.length ? '<b>' + hasil.length + ' baris</b> siap ditambahkan: ' + esc(hasil.slice(0, 6).map(function (o) { return o[K.kolom[0][0]]; }).join(', ')) + (hasil.length > 6 ? ', …' : '') : 'Belum ada baris yang terbaca.';
        $('modal-isi').querySelector('[data-ok]').disabled = !hasil.length;
      };
      $('modal-isi').onclick = function (e) {
        if (e.target.closest('[data-batal]')) { PN.tutupModal(); return; }
        if (!e.target.closest('[data-ok]') || !hasil.length) return;
        rows = rows.concat(hasil); PN.tutupModal(); render(); tandai(true);
        PN.toast(hasil.length + ' baris ditambahkan. Periksa, lalu tekan Simpan perubahan.', 'ok', 6000);
      };
      setTimeout(function () { $('tp-isi').focus(); }, 50);
    }
    function contohTempel() {
      return { rombel: 'VII A\t7\tNama Wali Kelas\nVII B\t7\t', mapel: 'IPS\tIlmu Pengetahuan Sosial\tUmum\t75\nPJOK\tPendidikan Jasmani\tUmum\t75', ruang: 'Lab Komputer 1\t36\tlab\nRuang VIII A\t32\thp' }[tab] || '';
    }
  }

  // Pengampu: diatur per guru. Satu jendela berisi mapel yang diajar dan rombelnya; tersimpan sekali tekan.
  function tabPengampu() {
    var m = A.ds.master, el = $('st-isi');
    var guru = A.ds.pengguna.filter(function (u) { return u.peran.indexOf('guru') > -1 && u.status !== 'nonaktif'; }).sort(function (a, b) { return a.nama.localeCompare(b.nama); });
    var nm = {}; m.mapel.forEach(function (x) { nm[x.id] = x; });
    var nr = {}; m.rombel.forEach(function (x) { nr[x.id] = x; });
    var cari = '';
    function per() { var o = {}; m.pengampu.forEach(function (p) { (o[p.id_guru] = o[p.id_guru] || []).push(p); }); return o; }
    function ringkas(daftar) {
      var g = {};
      (daftar || []).forEach(function (p) { (g[p.id_mapel] = g[p.id_mapel] || []).push(p.id_rombel); });
      return Object.keys(g).map(function (idm) {
        var rb = g[idm].map(function (id) { return nr[id] ? nr[id].nama : id; }).sort();
        return '<span class="chip pengampu-chip"><b>' + esc(nm[idm] ? (nm[idm].kode || nm[idm].nama) : idm) + '</b> ' + esc(rb.join(', ')) + '</span>';
      }).join(' ');
    }
    function render(sorot) {
      var p = per(), tanpa = guru.filter(function (g) { return !p[g.id]; }).length;
      var tampil = guru.filter(function (g) { return !cari || g.nama.toLowerCase().indexOf(cari) > -1; });
      el.innerHTML = '<div class="kepala-bagian"><div><h2>Pengampu: siapa mengajar apa di rombel mana</h2><p>Tekan <b>Atur</b> pada nama guru, centang mapel dan rombelnya, lalu simpan. Pengampu menentukan soal dan nilai yang bisa diolah setiap guru.</p></div></div>' +
        (!m.mapel.length || !m.rombel.length ? '<div class="alert alert-warn">' + ikon('alert') + '<span>Isi dulu tab <a href="#/staf/mapel">Mapel</a> dan <a href="#/staf/rombel">Rombel</a>.</span></div>' : '') +
        '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>' + guru.length + ' guru</h2><p>' + (tanpa ? '<span class="nilai-remed">' + tanpa + ' guru belum punya pengampu</span>' : 'Semua guru sudah punya pengampu') + '</p></div>' +
        '<input class="input pilih-sm" id="pa-cari" placeholder="Cari nama guru" value="' + esc(cari) + '" style="max-width:240px"></div>' +
        '<div class="tabel-gulir"><table class="tabel tabel-ringkas"><thead><tr><th>Guru</th><th>Mapel &amp; rombel yang diampu</th><th></th></tr></thead><tbody>' +
        tampil.map(function (g) {
          return '<tr' + (g.id === sorot ? ' class="baris-sorot"' : '') + ' data-g="' + esc(g.id) + '"><td class="utama-sel"><b>' + esc(g.nama) + '</b><span class="sub mono">' + esc(g.username) + '</span></td><td>' + (ringkas(p[g.id]) || '<span class="muted kecil">Belum ada</span>') + '</td>' +
            '<td class="aksi"><button class="btn ' + (p[g.id] ? 'btn-secondary' : 'btn-primary') + ' btn-sm" data-atur="' + esc(g.id) + '">' + ikon('edit', 'ic-sm') + 'Atur</button></td></tr>';
        }).join('') + '</tbody></table></div></section>';
      $('pa-cari').oninput = function () { cari = this.value.trim().toLowerCase(); var pos = this.selectionStart; render(); var c = $('pa-cari'); c.focus(); c.setSelectionRange(pos, pos); };
      if (sorot) { var tr = el.querySelector('.baris-sorot'); if (tr) tr.scrollIntoView({ block: 'center' }); }
    }
    el.onclick = function (e) { var b = e.target.closest('[data-atur]'); if (b) atur(guru.filter(function (g) { return g.id === b.getAttribute('data-atur'); })[0]); };
    render();

    function atur(g) {
      var lama = {}; (per()[g.id] || []).forEach(function (p) { lama[p.id_mapel + '|' + p.id_rombel] = 1; });
      var pilih = JSON.parse(JSON.stringify(lama));
      var mapelAktif = {}; Object.keys(lama).forEach(function (k) { mapelAktif[k.split('|')[0]] = 1; });
      var tingkat = {}; m.rombel.forEach(function (r) { var t = r.tingkat || '-'; (tingkat[t] = tingkat[t] || []).push(r); });
      var urutTingkat = Object.keys(tingkat).sort(function (a, b) { return (Number(a) || 99) - (Number(b) || 99); });
      function isi() {
        var mp = m.mapel.slice().sort(function (a, b) { return a.nama.localeCompare(b.nama); });
        return '<p class="label">1. Mapel yang diajar</p><div class="chip-pilih">' + mp.map(function (x) {
          return '<button type="button" class="' + (mapelAktif[x.id] ? 'aktif' : '') + '" data-mp="' + esc(x.id) + '">' + (mapelAktif[x.id] ? ikon('check', 'ic-sm') : '') + esc(x.nama) + '</button>';
        }).join('') + '</div>' +
          (Object.keys(mapelAktif).length ? '<p class="label" style="margin-top:18px">2. Rombel untuk setiap mapel</p>' : '<p class="muted kecil" style="margin-top:14px">Pilih minimal satu mapel.</p>') +
          mp.filter(function (x) { return mapelAktif[x.id]; }).map(function (x) {
            var n = Object.keys(pilih).filter(function (k) { return k.split('|')[0] === x.id; }).length;
            return '<div class="pengampu-mapel"><div class="pengampu-mapel-kepala"><b>' + esc(x.nama) + '</b><span class="muted kecil">' + n + ' rombel dipilih</span></div>' +
              urutTingkat.map(function (t) {
                return '<div class="pengampu-tingkat"><span class="kecil muted">' + (t === '-' ? 'Lainnya' : 'Kelas ' + esc(({ 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V', 6: 'VI', 7: 'VII', 8: 'VIII', 9: 'IX', 10: 'X', 11: 'XI', 12: 'XII' })[t] || t)) + '</span><div class="chip-pilih">' +
                  tingkat[t].map(function (r) { var k = x.id + '|' + r.id; return '<button type="button" class="' + (pilih[k] ? 'aktif' : '') + '" data-k="' + esc(k) + '">' + (pilih[k] ? ikon('check', 'ic-sm') : '') + esc(r.nama) + '</button>'; }).join('') +
                  '<button type="button" class="tautan-kecil" data-semua="' + esc(x.id + '|' + t) + '">semua</button></div></div>';
              }).join('') + '</div>';
          }).join('');
      }
      function ringkasan() {
        var tambah = Object.keys(pilih).filter(function (k) { return !lama[k]; }).length, kurang = Object.keys(lama).filter(function (k) { return !pilih[k]; }).length;
        return tambah || kurang ? '<span class="pill pill-warn">' + (tambah ? '+' + tambah + ' ' : '') + (kurang ? '−' + kurang : '') + ' belum disimpan</span>' : '<span class="muted kecil">Tidak ada perubahan</span>';
      }
      PN.modal('<div class="modal-kepala"><h2>Atur pengampu · ' + esc(g.nama) + '</h2><p>Centang mapel, lalu rombel tempat beliau mengajar mapel itu.</p></div><div class="modal-isi" id="pa-isi">' + isi() + '</div>' +
        '<div class="modal-kaki"><span id="pa-ringkas">' + ringkasan() + '</span><span class="spasi"></span><button class="btn btn-secondary" data-batal>Batal</button><button class="btn btn-primary" data-ok>Simpan</button></div>', 'lebar');
      function segarIsi() { var y = $('pa-isi').scrollTop; $('pa-isi').innerHTML = isi(); $('pa-isi').scrollTop = y; $('pa-ringkas').innerHTML = ringkasan(); }
      $('modal-isi').onclick = function (e) {
        var b = e.target.closest('[data-mp]');
        if (b) {
          var id = b.getAttribute('data-mp');
          if (mapelAktif[id]) { delete mapelAktif[id]; Object.keys(pilih).forEach(function (k) { if (k.split('|')[0] === id) delete pilih[k]; }); }
          else mapelAktif[id] = 1;
          segarIsi(); return;
        }
        var k = e.target.closest('[data-k]');
        if (k) { var kk = k.getAttribute('data-k'); if (pilih[kk]) delete pilih[kk]; else pilih[kk] = 1; segarIsi(); return; }
        var sm = e.target.closest('[data-semua]');
        if (sm) {
          var bagi = sm.getAttribute('data-semua').split('|'), kunci = tingkat[bagi[1]].map(function (r) { return bagi[0] + '|' + r.id; });
          var semua = kunci.every(function (x) { return pilih[x]; });
          kunci.forEach(function (x) { if (semua) delete pilih[x]; else pilih[x] = 1; });
          segarIsi(); return;
        }
        if (e.target.closest('[data-batal]')) { PN.tutupModal(); return; }
        var ok = e.target.closest('[data-ok]'); if (!ok) return;
        var baris = Object.keys(pilih).filter(function (x) { return !lama[x]; }).map(function (x) { var q = x.split('|'); return { id_guru: g.id, id_mapel: q[0], id_rombel: q[1] }; });
        var hapus = Object.keys(lama).filter(function (x) { return !pilih[x]; }).map(function (x) { return g.id + '|' + x; });
        if (!baris.length && !hapus.length) { PN.tutupModal(); return; }
        ok.disabled = true; ok.innerHTML = '<span class="putar"></span>Menyimpan…';
        PN.panggil('simpanMaster', { tabel: 'Pengampu', baris: baris, hapus: hapus }).then(function (r) {
          if (!r.ok) { ok.disabled = false; ok.textContent = 'Simpan'; PN.toast(r.pesan, 'danger', 7000); return; }
          A.ds.master = r.data.master; m = A.ds.master;
          PN.tutupModal();
          PN.toast('Pengampu ' + g.nama + ' tersimpan' + (baris.length ? ': ' + baris.length + ' ditambah' : '') + (hapus.length ? (baris.length ? ', ' : ': ') + hapus.length + ' dihapus' : '') + '.', 'ok');
          var y = window.scrollY; render(g.id); window.scrollTo(0, y);
          PN.segarkanBoot();
        });
      };
    }
  }

  // =========================================================================
  // W-24 Jadwal ujian
  // =========================================================================
  function halamanJadwal(bagian) {
    if (bagian[0] && admin()) return editorJadwal(bagian[0] === 'baru' ? null : bagian[0]);
    PN.judul('Jadwal Ujian');
    PN.konten().innerHTML = PN.bannerMode() + '<div class="kepala-bagian"><div><h2>Jadwal ujian</h2><p>Ujian → sesi → ruang → peserta. File Rekaman Jawaban setiap sesi dibuat saat jadwal disimpan.</p></div>' +
      (admin() ? '<a class="btn btn-primary" href="#/jadwal/baru">' + ikon('plus', 'ic-sm') + 'Buat jadwal</a>' : '') + '</div><section class="kartu-blok"><div id="jd-daftar"><div style="padding:20px"><div class="kerangka-muat"></div></div></div></section>';
    PN.muat('ujian', 'daftarUjian', {}, function (d, c, g) {
      var el = $('jd-daftar'); if (!el) return;
      if (!d) { el.innerHTML = '<div class="kosong-isi"><p>' + esc(g ? g.pesan : 'Gagal memuat.') + '</p></div>'; return; }
      A.ujian = d;
      var hapusJalan = A.hapusJalan || {};
      var tampil = d.ujian.filter(function (u) { return !hapusJalan[u.id]; });   // v1.2.7: sedang dihapus di latar
      if (!tampil.length) { el.innerHTML = '<div class="kosong-isi">' + ikon('calendar') + '<p><b>Belum ada jadwal ujian.</b></p></div>'; return; }
      el.innerHTML = '<div class="kartu-ujian-list">' + tampil.map(function (u) {
        var n = u.sesi.reduce(function (a, s) { return a + s.jumlah; }, 0), buka = u.sesi.some(function (s) { return s.status !== 'Belum dibuka'; });
        return '<div class="kartu-ujian"><div><h3>' + esc(u.nama) + ' ' + pillStatusUjian(u.status) + '</h3><p>' + esc(u.jenis) + ' · ' + esc(u.mapel || '-') + ' · paket ' + esc(u.nama_paket || '-') + (u.paket_dikunci ? '' : ' <span class="pill pill-warn">belum dikunci</span>') + '</p>' +
          '<p>' + PN.tanggal(u.tanggal) + ' · ' + u.durasi + ' menit · ' + u.sesi.length + ' sesi · ' + n + ' peserta' + (u.sesi.some(function (s) { return !s.pengawas_id; }) ? ' · <span style="color:var(--warn)">ada sesi tanpa pengawas</span>' : '') + '</p></div>' +
          (admin() ? '<div class="baris-aksi"><a class="btn btn-secondary btn-sm" href="#/jadwal/' + encodeURIComponent(u.id) + '">' + ikon('edit', 'ic-sm') + (buka ? 'Pengawas' : 'Ubah') + '</a>' +
            (['Draf', 'Terjadwal', 'Siap'].indexOf(u.status) > -1 ? '<a class="btn btn-primary btn-sm" href="#/kesiapan/' + encodeURIComponent(u.id) + '">' + ikon('shield', 'ic-sm') + 'Cek Kesiapan</a>' : '') +
            (!buka ? '<button class="tombol-ikon bahaya" data-hapus="' + esc(u.id) + '" aria-label="Hapus jadwal">' + ikon('trash', 'ic-sm') + '</button>' :
              '<button class="btn btn-ghost btn-sm" style="color:var(--danger)" data-batalkan="' + esc(u.id) + '" title="Untuk ujian yang salah paket atau simulasi">' + ikon('x', 'ic-sm') + 'Batalkan</button>') + '</div>' : '') + '</div>';
      }).join('') + '</div>';
      el.onclick = function (e) {
        var bt = e.target.closest('[data-batalkan]');
        if (bt) { batalkanUjian(d.ujian.filter(function (u) { return u.id === bt.getAttribute('data-batalkan'); })[0]); return; }
        var h = e.target.closest('[data-hapus]'); if (!h) return;
        PN.konfirmasi('Hapus jadwal ujian?', '<p>Sesi, pembagian peserta, dan file Rekaman Jawaban (masih kosong) ikut dihapus.</p>', 'Hapus', true).then(function (ya) {
          if (!ya) return;
          // v1.2.7: kartu langsung hilang; server menghapus di latar. Bila server menolak, kartu kembali dengan pesannya.
          var id = h.getAttribute('data-hapus'), kartu = h.closest('.kartu-ujian');
          A.hapusJalan = A.hapusJalan || {}; A.hapusJalan[id] = 1;
          if (kartu) kartu.remove();
          if (!el.querySelector('.kartu-ujian')) el.innerHTML = '<div class="kosong-isi">' + ikon('calendar') + '<p><b>Belum ada jadwal ujian.</b></p></div>';
          PN.panggil('hapusUjian', { id: id }).then(function (r) {
            delete A.hapusJalan[id];
            PN.lupakan('ujian'); A.ujian = null;
            if (!r.ok && r.kode !== 'DATA') {
              PN.toast('Jadwal belum terhapus: ' + (r.pesan || 'coba lagi.'), 'danger', 8000);
              if ($('jd-daftar')) halamanJadwal([]);
              return;
            }
            PN.toast('Jadwal dihapus.', 'ok');
            PN.segarkanBoot();
          });
        });
      };
    }, { simpan: false });
  }

  function editorJadwal(id) {
    PN.judul(id ? 'Ubah Jadwal' : 'Buat Jadwal', 'Jadwal Ujian');
    PN.konten().innerHTML = '<p><a class="btn btn-ghost btn-sm" href="#/jadwal">' + ikon('arrow-l', 'ic-sm') + 'Kembali</a></p><div id="je-isi"><div class="kerangka-muat"></div></div>';
    A.edit = id || null;
    Promise.all([muatSekolah(), muatUjian()]).then(function () {
      // Tidak ada di daftar simpanan (mis. baru dibuat di perangkat lain): pastikan ke server sebelum menyatakan tidak ada
      if (id && !A.ujian.ujian.some(function (u) { return u.id === id; })) {
        return PN.panggil('daftarUjian', {}, { segar: true }).then(function (r) { if (!r.ok) throw new Error(r.pesan); A.ujian = r.data; A.jadwalT = Date.now(); });
      }
    }).then(function () {
      if (A.edit !== (id || null) || !$('je-isi')) return;   // sudah pindah halaman
      var ds = A.ds, U = A.ujian;
      var lama = id ? U.ujian.filter(function (u) { return u.id === id; })[0] : null;
      if (id && !lama) { jadwalHilang(); return; }
      var aktif = ds.peserta.filter(function (p) { return p.status !== 'nonaktif'; });
      var pesertaPeta = {}; ds.peserta.forEach(function (p) { pesertaPeta[p.id] = p; });
      var J = lama ? { id: lama.id, nama: lama.nama, jenis: lama.jenis, id_paket: lama.id_paket, durasi_menit: lama.durasi, id_ujian_induk: lama.induk } :
        { id: '', nama: '', jenis: 'PAS', id_paket: '', durasi_menit: 90, id_ujian_induk: '' };
      var sesi = lama ? lama.sesi.map(function (s) { return { id: s.id, id_ruang: s.id_ruang, mulai: s.mulai, selesai: s.selesai, pengawas_id: s.pengawas_id, id_paket: s.id_paket, peserta: (s.peserta || []).slice(), status: s.status }; }) : [];
      var rombelN = {}; aktif.forEach(function (p) { rombelN[p.rombel] = (rombelN[p.rombel] || 0) + 1; });
      var besok = new Date(); besok.setDate(besok.getDate() + 1); besok.setHours(7, 30, 0, 0);
      var el = $('je-isi');
      el.innerHTML = '<section class="kartu-blok" style="padding:20px"><h2 style="font-size:17px;margin-bottom:14px">1. Ujian</h2><div class="grid-form">' +
        '<label class="field lebar-penuh"><span class="label">Nama ujian</span><input class="input" id="je-nama" value="' + esc(J.nama) + '" placeholder="PAS Ganjil IPS VIII"></label>' +
        '<label class="field"><span class="label">Jenis</span><select class="input" id="je-jenis">' + JENIS_UJIAN.map(function (j) { return '<option' + (J.jenis === j ? ' selected' : '') + '>' + j + '</option>'; }).join('') + '</select></label>' +
        '<label class="field"><span class="label">Paket soal</span><select class="input" id="je-paket">' + opsiPaket(U.paket, J.id_paket) + '</select></label>' +
        '<label class="field"><span class="label">Durasi (menit)</span><input class="input" type="number" min="5" max="300" id="je-durasi" value="' + J.durasi_menit + '"></label>' +
        '<label class="field" id="je-induk-f"><span class="label">Ujian induk</span><select class="input" id="je-induk"><option value="">-</option>' + U.ujian.filter(function (u) { return u.id !== J.id && ['Susulan', 'Remedial'].indexOf(u.jenis) < 0; }).map(function (u) { return '<option value="' + esc(u.id) + '"' + (J.id_ujian_induk === u.id ? ' selected' : '') + '>' + esc(u.nama) + '</option>'; }).join('') + '</select></label>' +
        '</div></section>' +
        '<section class="kartu-blok" style="padding:20px"><h2 style="font-size:17px;margin-bottom:6px">2. Peserta, ruang, dan waktu</h2><p class="muted kecil" style="margin:0 0 14px">Pilih rombel (atau usulan susulan/remedial) dan ruang, lalu tekan <b>Bagi otomatis</b>. Hasilnya bisa diubah sebelum disimpan.</p>' +
        '<div id="je-pilih-peserta"></div>' +
        '<p class="label" style="margin-top:14px">Ruang</p><div class="pilih-grid">' + ds.master.ruang.map(function (r) { return '<label class="pilih-kartu"><input type="checkbox" class="kotak-cek" value="' + esc(r.id) + '" data-ruang><span>' + esc(r.nama) + '<small>' + r.kapasitas + ' kursi · ' + (r.jenis_perangkat === 'hp' ? 'HP siswa' : 'lab') + '</small></span></label>'; }).join('') + '</div>' +
        '<div class="grid-form" style="margin-top:14px"><label class="field"><span class="label">Mulai gelombang pertama</span><input class="input" type="datetime-local" id="je-mulai" value="' + waktuInput(sesi[0] ? sesi[0].mulai : besok.getTime()) + '"></label>' +
        '<label class="field"><span class="label">Jeda antargelombang (menit)</span><input class="input" type="number" min="0" max="240" id="je-jeda" value="15"></label>' +
        '<label class="field"><span class="label">Kelonggaran jam selesai (menit)</span><input class="input" type="number" min="0" max="120" id="je-longgar" value="15"></label></div>' +
        '<button class="btn btn-secondary" id="je-bagi">' + ikon('users', 'ic-sm') + 'Bagi otomatis</button></section>' +
        '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>3. Sesi</h2><p id="je-ringkas"></p></div></div><div id="je-sesi"></div></section>' +
        '<div class="bilah-simpan"><span class="teks" id="je-status"></span><button class="btn btn-primary" id="je-simpan">' + ikon('check', 'ic-sm') + 'Simpan jadwal</button></div>';
      segarkanPilihanPaket(J.id_paket, J.id);
      var pilihan = {}; // id peserta → true (mode susulan/remedial)
      function renderPilihPeserta() {
        var jenis = $('je-jenis').value, khusus = jenis === 'Susulan' || jenis === 'Remedial';
        $('je-induk-f').style.display = khusus ? '' : 'none';
        var w = $('je-pilih-peserta');
        if (!khusus) {
          w.innerHTML = '<p class="label">Rombel</p><div class="pilih-grid">' + Object.keys(rombelN).sort().map(function (r) { return '<label class="pilih-kartu"><input type="checkbox" class="kotak-cek" value="' + esc(r) + '" data-rombel><span>' + esc(r) + '<small>' + rombelN[r] + ' peserta</small></span></label>'; }).join('') + '</div>';
          return;
        }
        w.innerHTML = '<div class="baris-aksi"><button class="btn btn-secondary btn-sm" id="je-usul">' + ikon('list', 'ic-sm') + 'Usulkan peserta ' + jenis.toLowerCase() + '</button><span class="kecil muted">' + Object.keys(pilihan).length + ' peserta dipilih</span></div><div id="je-usulan" style="margin-top:10px"></div>';
        $('je-usul').onclick = function () {
          var ind = $('je-induk').value;
          if (!ind) { PN.toast('Pilih ujian induk terlebih dahulu.', 'warn'); return; }
          PN.panggil('usulPeserta', { id_induk: ind, jenis: jenis }).then(function (r) {
            if (!r.ok) { PN.toast(r.pesan, 'danger'); return; }
            r.data.usulan.forEach(function (x) { pilihan[x.id] = true; });
            $('je-usulan').innerHTML = r.data.usulan.length ? '<table class="tabel tabel-ringkas"><thead><tr><th></th><th>Nama</th><th>Rombel</th><th>Alasan</th></tr></thead><tbody>' +
              r.data.usulan.map(function (x) { return '<tr><td><input type="checkbox" class="kotak-cek" checked data-usul="' + esc(x.id) + '"></td><td>' + esc(x.nama) + '</td><td>' + esc(x.rombel) + '</td><td>' + esc(x.alasan) + '</td></tr>'; }).join('') + '</tbody></table>' :
              '<p class="muted">Tidak ada usulan peserta.</p>';
            w.querySelector('.kecil').textContent = Object.keys(pilihan).length + ' peserta dipilih';
          });
        };
        w.onchange = function (e) { var c = e.target.closest('[data-usul]'); if (!c) return; if (c.checked) pilihan[c.getAttribute('data-usul')] = true; else delete pilihan[c.getAttribute('data-usul')]; w.querySelector('.kecil').textContent = Object.keys(pilihan).length + ' peserta dipilih'; };
      }
      function renderSesi() {
        var ruang = {}; ds.master.ruang.forEach(function (r) { ruang[r.id] = r; });
        var pg = U.pengawas || [];
        var total = sesi.reduce(function (a, s) { return a + s.peserta.length; }, 0);
        $('je-ringkas').textContent = sesi.length + ' sesi · ' + total + ' peserta';
        $('je-sesi').innerHTML = sesi.length ? '<div class="tabel-gulir"><table class="tabel tabel-ringkas"><thead><tr><th>Ruang</th><th>Mulai</th><th>Selesai</th><th>Pengawas</th><th>Peserta</th><th></th></tr></thead><tbody>' +
          sesi.map(function (s, i) {
            var kunci = s.status && s.status !== 'Belum dibuka';
            var rb = {}; s.peserta.forEach(function (p) { var r = (pesertaPeta[p] || {}).rombel || '?'; rb[r] = (rb[r] || 0) + 1; });
            var lewat = ruang[s.id_ruang] && s.peserta.length > ruang[s.id_ruang].kapasitas;
            return '<tr><td><select class="input" data-s="' + i + '" data-k="id_ruang"' + (kunci ? ' disabled' : '') + '>' + ds.master.ruang.map(function (r) { return '<option value="' + esc(r.id) + '"' + (s.id_ruang === r.id ? ' selected' : '') + '>' + esc(r.nama) + '</option>'; }).join('') + '</select></td>' +
              '<td><input class="input" type="datetime-local" data-s="' + i + '" data-k="mulai" value="' + waktuInput(s.mulai) + '"' + (kunci ? ' disabled' : '') + '></td>' +
              '<td><input class="input" type="datetime-local" data-s="' + i + '" data-k="selesai" value="' + waktuInput(s.selesai) + '"' + (kunci ? ' disabled' : '') + '></td>' +
              '<td><select class="input" data-s="' + i + '" data-k="pengawas_id"><option value="">Belum ditugaskan</option>' + pg.map(function (g) { return '<option value="' + esc(g.id) + '"' + (s.pengawas_id === g.id ? ' selected' : '') + '>' + esc(g.nama) + '</option>'; }).join('') + '</select></td>' +
              '<td><b' + (lewat ? ' style="color:var(--danger)"' : '') + '>' + s.peserta.length + '</b><span class="sub kecil muted">' + Object.keys(rb).sort().map(function (k) { return esc(k) + ' ' + rb[k]; }).join(', ') + '</span>' + (kunci ? '<span class="pill pill-warn">' + esc(s.status) + '</span>' : '') + '</td>' +
              '<td class="aksi">' + (kunci ? '' : '<button class="tombol-ikon bahaya" data-hapus-sesi="' + i + '" aria-label="Hapus sesi">' + ikon('trash', 'ic-sm') + '</button>') + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="kosong-isi"><p>Belum ada sesi. Pilih peserta dan ruang, lalu tekan Bagi otomatis.</p></div>';
      }
      $('je-jenis').onchange = renderPilihPeserta;
      renderPilihPeserta(); renderSesi();
      if (lama) lama.sesi.forEach(function (s) { var c = el.querySelector('[data-ruang][value="' + s.id_ruang + '"]'); if (c) c.checked = true; });
      $('je-bagi').onclick = function () {
        var jenis = $('je-jenis').value, khusus = jenis === 'Susulan' || jenis === 'Remedial';
        var dipilih;
        if (khusus) dipilih = aktif.filter(function (p) { return pilihan[p.id]; });
        else {
          var rb = Array.prototype.filter.call(el.querySelectorAll('[data-rombel]'), function (x) { return x.checked; }).map(function (x) { return x.value; });
          dipilih = aktif.filter(function (p) { return rb.indexOf(p.rombel) > -1; });
        }
        var ruang = Array.prototype.filter.call(el.querySelectorAll('[data-ruang]'), function (x) { return x.checked; }).map(function (x) { return ds.master.ruang.filter(function (r) { return r.id === x.value; })[0]; });
        if (!dipilih.length) { PN.toast('Pilih rombel atau peserta terlebih dahulu.', 'warn'); return; }
        if (!ruang.length) { PN.toast('Pilih minimal satu ruang.', 'warn'); return; }
        var terkunci = sesi.filter(function (s) { return s.status && s.status !== 'Belum dibuka'; });
        if (terkunci.length) { PN.toast('Sesi yang sudah dibuka tidak bisa dibagi ulang.', 'warn'); return; }
        dipilih.sort(function (a, b) { return a.rombel.localeCompare(b.rombel) || a.nama.localeCompare(b.nama); });
        var durasi = Number($('je-durasi').value) || 90, jeda = Number($('je-jeda').value) || 0, longgar = Number($('je-longgar').value) || 0;
        var mulai = dariWaktuInput($('je-mulai').value);
        if (!mulai) { PN.toast('Isi waktu mulai.', 'warn'); return; }
        var kap = ruang.reduce(function (a, r) { return a + r.kapasitas; }, 0), gel = Math.ceil(dipilih.length / kap), k = 0;
        var lamaId = sesi.map(function (s) { return s.id; }).filter(Boolean);
        sesi = [];
        for (var g = 0; g < gel; g++) {
          var m0 = mulai + g * (durasi + jeda) * 60e3;
          ruang.forEach(function (r) {
            var ambil = dipilih.slice(k, k + r.kapasitas); k += ambil.length;
            if (ambil.length) sesi.push({ id: lamaId.shift() || '', id_ruang: r.id, mulai: m0, selesai: m0 + (durasi + longgar) * 60e3, pengawas_id: '', peserta: ambil.map(function (p) { return p.id; }) });
          });
        }
        renderSesi();
        PN.toast(dipilih.length + ' peserta dibagi ke ' + sesi.length + ' sesi (' + gel + ' gelombang).', 'ok');
      };
      $('je-sesi').onchange = function (e) {
        var x = e.target; if (!x.hasAttribute('data-s')) return;
        var s = sesi[Number(x.getAttribute('data-s'))], k = x.getAttribute('data-k');
        s[k] = k === 'mulai' || k === 'selesai' ? dariWaktuInput(x.value) : x.value;
        if (k === 'id_ruang') renderSesi();
      };
      $('je-sesi').onclick = function (e) { var h = e.target.closest('[data-hapus-sesi]'); if (h) { sesi.splice(Number(h.getAttribute('data-hapus-sesi')), 1); renderSesi(); } };
      $('je-simpan').onclick = function () {
        var d = { ujian: { id: J.id, nama: $('je-nama').value.trim(), jenis: $('je-jenis').value, id_paket: $('je-paket').value, durasi_menit: Number($('je-durasi').value), id_ujian_induk: $('je-induk').value },
          sesi: sesi.map(function (s) { return { id: s.id, id_ruang: s.id_ruang, mulai: s.mulai, selesai: s.selesai, pengawas_id: s.pengawas_id, id_paket: s.id_paket || '', peserta: s.peserta }; }) };
        if (!d.ujian.nama) { PN.toast('Isi nama ujian.', 'warn'); return; }
        if (!d.ujian.id_paket) { PN.toast('Pilih paket soal.', 'warn'); return; }
        var b = $('je-simpan'); b.disabled = true; b.innerHTML = '<span class="putar"></span>Menyimpan & membuat file Rekaman…';
        PN.panggil('simpanUjian', d, { timeout: 300000 }).then(function (r) {
          b.disabled = false; b.innerHTML = ikon('check', 'ic-sm') + 'Simpan jadwal';
          if (!r.ok && r.kode === 'DATA' && /^Ujian tidak ditemukan/.test(r.pesan || '') && J.id) { jadwalHilang(); return; }
          if (!r.ok) { PN.toast(r.pesan, 'danger', 8000); return; }
          A.edit = null;
          PN.toast('Jadwal tersimpan: ' + r.data.sesi + ' sesi, ' + r.data.file_baru + ' file Rekaman dibuat.', 'ok', 6000);
          A.ujian = null; PN.lupakan('ujian'); PN.segarkanBoot();
          location.hash = '#/kesiapan/' + encodeURIComponent(r.data.id);
        });
      };
    }).catch(function (e) { $('je-isi').innerHTML = '<div class="alert alert-danger">' + esc(e.message) + '</div>'; });
  }

  // =========================================================================
  // W-21 Cek Kesiapan
  // =========================================================================
  function halamanKesiapan(bagian) {
    PN.judul('Cek Kesiapan');
    PN.konten().innerHTML = PN.bannerMode() + '<section class="kartu-blok" style="padding:18px 20px"><div class="baris-aksi"><label class="field" style="margin:0;flex:1;min-width:240px"><span class="label">Ujian</span><select class="input" id="ck-ujian"><option value="">Memuat…</option></select></label>' +
      '<button class="btn btn-primary" id="ck-jalan" style="align-self:flex-end">' + ikon('shield', 'ic-sm') + 'Jalankan cek</button></div></section><section class="kartu-blok" id="ck-hasil" hidden></section>';
    muatUjian(true).then(function (U) {
      var daftar = U.ujian.filter(function (u) { return ['Draf', 'Terjadwal', 'Siap', 'Berlangsung'].indexOf(u.status) > -1; });
      $('ck-ujian').innerHTML = daftar.length ? daftar.map(function (u) { return '<option value="' + esc(u.id) + '"' + (bagian[0] === u.id ? ' selected' : '') + '>' + esc(u.nama) + ' · ' + PN.tanggal(u.tanggal) + ' (' + u.status + ')</option>'; }).join('') : '<option value="">Tidak ada ujian mendatang</option>';
      if (bagian[0]) jalankanCek();
    }, galatHalaman);
    $('ck-jalan').onclick = jalankanCek;
  }

  function jalankanCek() {
    var id = $('ck-ujian').value; if (!id) return;
    var el = $('ck-hasil'), b = $('ck-jalan');
    el.hidden = false; el.innerHTML = '<div style="padding:20px"><div class="kerangka-muat"></div><p class="muted kecil">Memeriksa paket, menyusun paket siswa (F-35), dan menguji koneksi…</p></div>';
    b.disabled = true;
    var t0 = performance.now();
    // v1.2.7: tiga ping dikirim bersamaan (dulu berurutan, sehingga cek selalu menunggu 3× waktu tempuh walau pemeriksaan server sudah selesai)
    var ping = Promise.all([0, 1, 2].map(function () { var t = performance.now(); return API.panggil('ping', {}, '', { timeout: 20000 }).then(function (r) { return r.ok ? performance.now() - t : -1; }); }));
    Promise.all([PN.panggil('cekKesiapan', { id_ujian: id }, { timeout: 180000 }), ping]).then(function (r) {
      b.disabled = false;
      if (!r[0].ok) { el.innerHTML = '<div class="alert alert-danger" style="margin:16px">' + esc(r[0].pesan) + '</div>'; return; }
      var item = r[0].data.item.slice(), lat = r[1].filter(function (x) { return x > 0; }).sort(function (a, b) { return a - b; });
      var med = lat.length ? lat[Math.floor(lat.length / 2)] : -1;
      item.push({ kode: 'koneksi', status: med < 0 ? 'merah' : med > 5000 ? 'kuning' : 'ok', judul: 'Uji koneksi ke server', pesan: med < 0 ? 'Server tidak bisa dihubungi dari perangkat ini.' : 'Waktu tempuh rata-rata ' + (med / 1000).toFixed(1).replace('.', ',') + ' detik.' });
      var merah = item.filter(function (x) { return x.status === 'merah'; }).length, kuning = item.filter(function (x) { return x.status === 'kuning'; }).length;
      el.innerHTML = '<div class="kartu-blok-kepala"><div><h2>' + (merah ? merah + ' hal perlu diperbaiki' : kuning ? 'Siap, dengan ' + kuning + ' catatan' : 'Semua siap') + '</h2><p>Diperiksa ' + PN.jam(Date.now()) + ' · ' + Math.round((performance.now() - t0) / 100) / 10 + ' detik · status ujian: ' + esc(r[0].data.status) + '</p></div></div>' +
        '<ul class="cek-daftar">' + item.map(function (x) {
          return '<li class="' + x.status + '"><span class="tanda">' + ikon(x.status === 'ok' ? 'check' : x.status === 'kuning' ? 'alert' : 'x') + '</span><div><b>' + esc(x.judul) + '</b><small>' + esc(x.pesan) + '</small></div>' +
            (x.tautan && x.status !== 'ok' ? '<a class="btn btn-secondary btn-sm" href="' + esc(x.tautan) + '">Perbaiki</a>' : '<span></span>') + '</li>';
        }).join('') + '</ul>';
      A.ujian = null; PN.segarkanBoot();
    });
  }

  // =========================================================================
  // W-25 Cetak dokumen & W-29 Berita acara
  // =========================================================================
  // v1.2.6: data dokumen (daftar hadir, berita acara kosong, jadwal pengawas) disiapkan di latar begitu pilihan dibuat,
  // sehingga tombol Cetak langsung membuka jendela cetak. Disimpan 90 detik dan dibuang setiap kali halaman Cetak dibuka.
  var _dok = {};
  function ambilDok(param) {
    var k = JSON.stringify(param), x = _dok[k];
    if (x && Date.now() - x.t < 90000) return x.p;
    var p = PN.panggil('dokumen', param).then(function (r) { if (!r || !r.ok) delete _dok[k]; return r; }, function (e) { delete _dok[k]; throw e; });
    _dok[k] = { t: Date.now(), p: p };
    return p;
  }
  /** Tombol menunjukkan sedang menyiapkan selama p berjalan (dan tidak bisa diklik dua kali). */
  function tungguTombol(b, p) {
    if (!b || b.disabled) return p;
    var asli = b.innerHTML; b.disabled = true; b.innerHTML = '<span class="putar"></span>Menyiapkan dokumen…';
    var pulih = function () { b.disabled = false; b.innerHTML = asli; };
    return p.then(function (r) { pulih(); return r; }, function (e) { pulih(); throw e; });
  }

  function halamanCetak(bagian) {
    var tab = bagian[0] || 'kartu';
    _dok = {};
    PN.judul('Cetak Dokumen');
    var tabs = [['kartu', 'Kartu peserta'], ['hadir', 'Daftar hadir'], ['pengawas', 'Jadwal pengawas'], ['berita', 'Berita acara'], ['guru', 'Daftar guru']];
    PN.konten().innerHTML = '<nav class="tab-bar">' + tabs.map(function (t) { return '<a href="#/cetak/' + t[0] + '" class="' + (tab === t[0] ? 'aktif' : '') + '">' + t[1] + '</a>'; }).join('') + '</nav><section class="kartu-blok" style="padding:20px" id="ct-isi"><div class="kerangka-muat"></div></section>' +
      '<p class="muted kecil" style="margin:10px 2px">Kop dokumen memakai identitas di <a href="#/pengaturan">Pengaturan → Identitas &amp; kop dokumen</a>. Pilih kertas A4 dan skala 100% di jendela cetak.</p>';
    var el = $('ct-isi');
    if (tab === 'kartu') {
      muatSekolah(true).then(function (ds) {
        var n = {}; ds.peserta.forEach(function (p) { if (p.status !== 'nonaktif') n[p.rombel] = (n[p.rombel] || 0) + 1; });
        var rb = Object.keys(n).sort();
        el.innerHTML = '<p class="muted" style="margin-top:0">Kartu berisi username dan password siswa untuk semua ujian tahun ini, 8 kartu per lembar A4 dengan garis potong. Rombel yang sudah dicetak ditandai otomatis untuk Cek Kesiapan.</p>' +
          (rb.length ? '<p><button class="tautan" id="ct-semua">Pilih semua rombel</button></p><div class="pilih-grid">' +
          rb.map(function (r) { var t = ds.kartu_dicetak[r]; return '<label class="pilih-kartu"><input type="checkbox" class="kotak-cek" value="' + esc(r) + '" data-r><span>' + esc(r) + '<small>' + n[r] + ' siswa' + (t ? ' · dicetak ' + PN.tanggal(t) : ' · belum dicetak') + '</small></span></label>'; }).join('') + '</div>' :
          '<div class="kosong-isi"><p>Belum ada peserta. Impor peserta di menu Peserta.</p></div>') +
          '<div class="baris-aksi kanan" style="margin-top:16px"><label class="sakelar"><input type="checkbox" id="ct-foto"><i></i>Kotak foto 2 × 3</label><button class="btn btn-primary" id="ct-cetak"' + (rb.length ? '' : ' disabled') + '>' + ikon('printer', 'ic-sm') + 'Cetak kartu</button></div>';
        if ($('ct-semua')) $('ct-semua').onclick = function () { var cb = el.querySelectorAll('[data-r]'), semua = Array.prototype.every.call(cb, function (x) { return x.checked; }); Array.prototype.forEach.call(cb, function (x) { x.checked = !semua; }); };
        $('ct-cetak').onclick = function () {
          var rbp = Array.prototype.filter.call(el.querySelectorAll('[data-r]'), function (x) { return x.checked; }).map(function (x) { return x.value; });
          if (!rbp.length) { PN.toast('Pilih rombel.', 'warn'); return; }
          tungguTombol(this, PN.panggil('dokumen', { jenis: 'kartu', rombel: rbp })).then(function (r) {
            if (!r.ok) { PN.toast(r.pesan, 'danger'); return; }
            A.ds._sekolah = r.data.sekolah;
            cetakKartu(r.data.peserta, rbp, { foto: $('ct-foto').checked });
          });
        };
      }, galatHalaman);
      return;
    }
    if (tab === 'guru') {
      muatSekolah(true).then(function (ds) {
        var n = ds.pengguna.filter(function (u) { return u.status !== 'nonaktif'; }).length, nn = ds.pengguna.length - n;
        el.innerHTML = '<p class="muted" style="margin-top:0">Daftar akun guru dan staf beserta mata pelajaran dan rombel yang diampu, dengan tanda tangan kepala sekolah. Kepala sekolah di urutan pertama, lainnya urut nama. Password tidak ikut dicetak.</p>' +
          '<div class="baris-aksi" style="gap:18px"><label class="sakelar"><input type="checkbox" id="ct-nonaktif"' + (nn ? '' : ' disabled') + '><i></i>Sertakan akun nonaktif (' + nn + ')</label>' +
          '<label class="sakelar"><input type="checkbox" id="ct-username"><i></i>Tampilkan username</label></div>' +
          '<div class="baris-aksi kanan" style="margin-top:16px"><button class="btn btn-primary" id="ct-cetak"' + (ds.pengguna.length ? '' : ' disabled') + '>' + ikon('printer', 'ic-sm') + 'Cetak daftar guru (' + n + ' akun aktif)</button></div>';
        $('ct-cetak').onclick = function () { cetakDaftarGuru({ nonaktif: $('ct-nonaktif').checked, username: $('ct-username').checked }); };
      }, galatHalaman);
      return;
    }
    muatUjian(true).then(function (U) {
      if (!U.ujian.length) { el.innerHTML = '<div class="kosong-isi"><p><b>Belum ada jadwal ujian.</b></p><p>Buat jadwal di menu Jadwal Ujian.</p></div>'; return; }
      var urut = U.ujian.slice().sort(function (a, b) { return (b.tanggal || 0) - (a.tanggal || 0); });
      if (tab === 'pengawas') {
        var hari = Date.now() - 86400000, pilihAwal = urut.filter(function (u) { return u.tanggal >= hari; });
        if (!pilihAwal.length) pilihAwal = urut.slice(0, 1);
        el.innerHTML = '<p class="muted" style="margin-top:0">Pilih ujian yang masuk satu jadwal (mis. semua mapel Sumatif Akhir Semester). Jadwal diurutkan per hari dan jam.</p>' +
          '<p><button class="tautan" id="ct-semua">Pilih semua</button></p><div class="pilih-grid">' + urut.map(function (u) {
            return '<label class="pilih-kartu"><input type="checkbox" class="kotak-cek" value="' + esc(u.id) + '" data-u' + (pilihAwal.indexOf(u) > -1 ? ' checked' : '') + '><span>' + esc(u.nama) + '<small>' + esc(u.mapel || '-') + ' · ' + PN.tanggal(u.tanggal) + ' · ' + u.sesi.length + ' sesi</small></span></label>';
          }).join('') + '</div><div class="baris-aksi kanan" style="margin-top:16px"><button class="btn btn-primary" id="ct-buka">' + ikon('printer', 'ic-sm') + 'Cetak jadwal pengawas</button></div>';
        var dipilih = function () { return Array.prototype.filter.call(el.querySelectorAll('[data-u]'), function (x) { return x.checked; }).map(function (x) { return x.value; }); };
        var tSiap = null, siapkan = function () { clearTimeout(tSiap); tSiap = setTimeout(function () { var ids = dipilih(); if (ids.length) ambilDok({ jenis: 'pengawas', id_ujian: ids }); }, 600); };
        $('ct-semua').onclick = function () { var cb = el.querySelectorAll('[data-u]'), semua = Array.prototype.every.call(cb, function (x) { return x.checked; }); Array.prototype.forEach.call(cb, function (x) { x.checked = !semua; }); siapkan(); };
        el.addEventListener('change', siapkan); siapkan();
        $('ct-buka').onclick = function () {
          var ids = dipilih();
          if (!ids.length) { PN.toast('Pilih ujian.', 'warn'); return; }
          cetakPengawas(ids, this);
        };
        return;
      }
      var opsiUjian = urut.map(function (u) { return '<option value="' + esc(u.id) + '">' + esc(u.nama) + ' · ' + esc(u.mapel || '') + ' · ' + PN.tanggal(u.tanggal) + '</option>'; }).join('');
      el.innerHTML = '<div class="grid-form"><label class="field"><span class="label">Ujian</span><select class="input" id="ct-ujian">' + opsiUjian + '</select></label>' +
        '<label class="field"><span class="label">Ruang / sesi</span><select class="input" id="ct-sesi"></select></label></div>' +
        (tab === 'berita' ? '<p class="muted kecil">Pilih satu sesi untuk menulis catatan kejadian lalu mencetak, atau cetak lembar kosong semua ruang untuk diisi tangan oleh pengawas.</p>' : '') +
        '<div class="baris-aksi kanan">' + (tab === 'berita' ? '<button class="btn btn-secondary" id="ct-kosong">' + ikon('printer', 'ic-sm') + 'Cetak kosong semua ruang</button><button class="btn btn-primary" id="ct-buka">' + ikon('file', 'ic-sm') + 'Buka berita acara</button>' :
          '<button class="btn btn-primary" id="ct-buka">' + ikon('printer', 'ic-sm') + 'Cetak daftar hadir</button>') + '</div>';
      var ujianIni = function () { return U.ujian.filter(function (x) { return x.id === $('ct-ujian').value; })[0]; };
      var isiSesi = function () {
        var u = ujianIni();
        $('ct-sesi').innerHTML = u ? (tab === 'hadir' && u.sesi.length > 1 ? '<option value="*">Semua ruang (' + u.sesi.length + ' sesi, satu ruang per lembar)</option>' : '') +
          u.sesi.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.ruang) + ' · ' + PN.jam(s.mulai) + ' (' + s.jumlah + ' peserta)</option>'; }).join('') : '';
      };
      var sesiHadir = function () { var v = $('ct-sesi').value; return v === '*' ? ujianIni().sesi.map(function (x) { return x.id; }) : v; };
      var paramKosong = function () { var u = ujianIni(); return u && u.sesi.length ? { jenis: 'berita', id_sesi: u.sesi.map(function (x) { return x.id; }) } : null; };
      var siapkan = function () {
        if (tab === 'hadir') { if ($('ct-sesi').value) ambilDok({ jenis: 'hadir', id_sesi: sesiHadir() }); }
        else if (paramKosong()) ambilDok(paramKosong());
      };
      $('ct-ujian').onchange = function () { isiSesi(); siapkan(); }; isiSesi();
      $('ct-sesi').onchange = siapkan; siapkan();
      $('ct-buka').onclick = function () {
        var v = $('ct-sesi').value; if (!v) { PN.toast('Ujian ini belum punya sesi.', 'warn'); return; }
        if (tab === 'berita') { PN.beritaAcara(v); return; }
        cetakHadir(sesiHadir(), this);
      };
      if ($('ct-kosong')) $('ct-kosong').onclick = function () {
        var u = ujianIni(), pk = paramKosong(); if (!pk) { PN.toast('Ujian ini belum punya sesi.', 'warn'); return; }
        tungguTombol(this, ambilDok(pk)).then(function (r) {
          if (!r.ok) { PN.toast(r.pesan, 'danger'); return; }
          PN.cetak(r.data.daftar.map(function (x) { return htmlBerita(r.data.sekolah, x.sesi, x.peserta, null, true); }).join(''), 'Berita Acara ' + u.nama);
        });
      };
    }, galatHalaman);
  }

  function htmlHadir(sek, s, peserta) {
    return '<div class="halaman" data-satu="0.86">' + kopSekolah(sek) + judulDok('DAFTAR HADIR PESERTA', [String(s.nama_ujian || '').toUpperCase(), barisTahun(s.nama_ujian, sek)]) +
      '<table class="tanpa-garis identitas-dok"><tr><td>Mata Pelajaran</td><td>:</td><td>' + esc(s.mapel || '-') + '</td><td>Ruang</td><td>:</td><td>' + esc(s.ruang) + '</td></tr>' +
      '<tr><td>Hari, Tanggal</td><td>:</td><td>' + PN.tanggalPanjang(s.mulai) + '</td><td>Waktu</td><td>:</td><td>' + PN.jam(s.mulai) + ' – ' + PN.jam(s.selesai) + ' ' + zonaWaktu() + '</td></tr>' +
      '<tr><td>Kelas</td><td>:</td><td>' + esc(daftarRombel(peserta)) + '</td><td>Jumlah</td><td>:</td><td>' + peserta.length + ' peserta</td></tr></table>' +
      '<table class="tabel-dok hadir"><thead><tr><th style="width:9mm">No</th><th style="width:26mm">NIS</th><th>Nama Peserta</th><th style="width:17mm">Kelas</th><th colspan="2" style="width:52mm">Tanda Tangan</th><th style="width:16mm">Ket.</th></tr></thead><tbody>' +
      peserta.map(function (p, i) {
        var no = i + 1, kiri = no % 2 ? no + '. ……………' : '', kanan = no % 2 ? '' : no + '. ……………';
        return '<tr><td class="tengah">' + no + '</td><td>' + esc(p.nis) + '</td><td>' + esc(p.nama) + '</td><td class="tengah">' + esc(p.rombel) + '</td><td class="ttd-sel">' + kiri + '</td><td class="ttd-sel">' + kanan + '</td><td></td></tr>';
      }).join('') + '</tbody></table>' +
      '<div class="penutup-dok"><table class="tanpa-garis rekap-dok"><tr><td>Jumlah peserta seharusnya</td><td>:</td><td>' + peserta.length + ' orang</td></tr><tr><td>Jumlah peserta hadir</td><td>:</td><td>………… orang</td></tr><tr><td>Jumlah peserta tidak hadir</td><td>:</td><td>………… orang</td></tr></table>' +
      ttd([null, { atas: esc(tempatTtd(sek)) + ', ' + tanggalId(s.mulai), jabatan: 'Pengawas', nama: s.pengawas, nip: s.nip_pengawas }]) + '</div></div>';
  }

  function cetakHadir(idSesi, tombol) {
    tungguTombol(tombol, ambilDok({ jenis: 'hadir', id_sesi: idSesi })).then(function (r) {
      if (!r.ok) { PN.toast(r.pesan, 'danger'); return; }
      var d = r.data, daftar = d.daftar || [{ sesi: d.sesi, peserta: d.peserta }];
      PN.cetak(daftar.map(function (x) { return htmlHadir(d.sekolah, x.sesi, x.peserta); }).join(''), 'Daftar Hadir ' + (daftar.length > 1 ? daftar[0].sesi.nama_ujian : daftar[0].sesi.ruang));
    });
  }

  function cetakPengawas(ids, tombol) {
    tungguTombol(tombol, ambilDok({ jenis: 'pengawas', id_ujian: ids })).then(function (r) {
      if (!r.ok) { PN.toast(r.pesan, 'danger'); return; }
      var sek = r.data.sekolah, baris = [];
      (r.data.daftar || [r.data.ujian]).forEach(function (u) {
        u.sesi.forEach(function (s) { baris.push({ u: u, s: s, hari: new Date(s.mulai).toDateString() }); });
      });
      baris.sort(function (a, b) { return a.s.mulai - b.s.mulai || a.s.ruang.localeCompare(b.s.ruang); });
      var namaUjian = {}; (r.data.daftar || []).forEach(function (u) { namaUjian[String(u.nama).replace(/\s*[-–·:]?\s*(?:(?:kelas|tingkat)\s*[IVX\d]{1,4}|[IVX]{1,4})\s*$/i, '').trim().toUpperCase()] = 1; });
      var judul = Object.keys(namaUjian).length === 1 ? Object.keys(namaUjian)[0] : 'UJIAN BERBASIS KOMPUTER';
      var jumlahHari = {}; baris.forEach(function (b) { jumlahHari[b.hari] = (jumlahHari[b.hari] || 0) + 1; });
      var sudah = {}, no = 0;
      var isi = baris.map(function (b) {
        var awal = !sudah[b.hari]; sudah[b.hari] = 1; if (awal) no++;
        var kelas = Object.keys(b.s.rombel || {}).sort().join(', ') || (b.u.tingkat ? 'Kelas ' + b.u.tingkat : '-');
        return '<tr>' + (awal ? '<td class="tengah" rowspan="' + jumlahHari[b.hari] + '">' + no + '</td><td rowspan="' + jumlahHari[b.hari] + '">' + PN.tanggalPanjang(b.s.mulai) + '</td>' : '') +
          '<td class="tengah" style="white-space:nowrap">' + PN.jam(b.s.mulai) + ' – ' + PN.jam(b.s.selesai) + '</td><td>' + esc(b.u.mapel || b.u.nama) + '</td><td>' + esc(kelas) + '</td><td>' + esc(b.s.ruang) + '</td><td>' + esc(b.s.pengawas || '-') + '</td><td class="ttd-sel"></td></tr>';
      }).join('');
      PN.cetak('<div class="halaman" data-satu="0.82">' + kopSekolah(sek) + judulDok('JADWAL PENGAWAS UJIAN', [judul, barisTahun(judul, sek, sek.semester ? ' · SEMESTER ' + String(sek.semester).toUpperCase() : '')]) +
        '<table class="tabel-dok"><thead><tr><th style="width:8mm">No</th><th style="width:27mm">Hari, Tanggal</th><th>Waktu (' + zonaWaktu() + ')</th><th>Mata Pelajaran</th><th>Kelas</th><th>Ruang</th><th>Pengawas</th><th style="width:14mm">Paraf</th></tr></thead><tbody>' + isi + '</tbody></table>' +
        ttd([null, { atas: esc(tempatTtd(sek)) + ', ' + tanggalId(), jabatan: 'Kepala Sekolah', nama: sek.kepsek, nip: sek.nip_kepsek }]) + '</div>', 'Jadwal Pengawas');
    });
  }

  /** Berita acara format sekolah: tanggal terbilang, data pelaksanaan bernomor, catatan, tanda tangan pengawas & proktor. */
  function htmlBerita(sek, s, peserta, catatan, kosong) {
    var d = new Date(s.mulai), hari = d.toLocaleDateString('id-ID', { weekday: 'long' }), bulan = d.toLocaleDateString('id-ID', { month: 'long' });
    var hadir = peserta.filter(function (p) { return p.kehadiran === 'Hadir'; }), tidak = peserta.filter(function (p) { return p.kehadiran === 'Tidak hadir'; });
    var isiJumlah = !kosong && s.status === 'Ditutup';
    var titik = '<div class="garis-isi"></div><div class="garis-isi"></div><div class="garis-isi"></div><div class="garis-isi"></div>';
    return '<div class="halaman berita" data-satu="0.78">' + kopSekolah(sek) + judulDok('BERITA ACARA PELAKSANAAN', [String(s.nama_ujian || '').toUpperCase(), barisTahun(s.nama_ujian, sek)]) +
      '<p class="paragraf-dok">Pada hari ini <b>' + hari + '</b> tanggal <b>' + terbilang(d.getDate()) + '</b> bulan <b>' + bulan + '</b> tahun <b>' + terbilang(d.getFullYear()) + '</b>, di ' + esc(sek.nama || '') +
      ' telah diselenggarakan ' + esc(s.nama_ujian || '') + ' berbasis komputer (CBT) untuk mata pelajaran <b>' + esc(s.mapel || '-') + '</b>, dari pukul ' + PN.jam(s.mulai) + ' sampai dengan pukul ' + PN.jam(s.selesai) + ' ' + zonaWaktu() + '.</p>' +
      '<table class="tanpa-garis data-dok">' +
      '<tr><td class="no-dok">1.</td><td>Nama Sekolah</td><td>:</td><td>' + esc(sek.nama || '') + '</td></tr>' +
      '<tr><td></td><td>NPSN</td><td>:</td><td>' + esc(sek.npsn || '-') + '</td></tr>' +
      '<tr><td></td><td>Ruang</td><td>:</td><td>' + esc(s.ruang) + '</td></tr>' +
      '<tr><td></td><td>Kelas</td><td>:</td><td>' + esc(daftarRombel(peserta)) + '</td></tr>' +
      '<tr><td></td><td>Jumlah peserta seharusnya</td><td>:</td><td>' + peserta.length + ' orang</td></tr>' +
      '<tr><td></td><td>Jumlah peserta hadir</td><td>:</td><td>' + (isiJumlah ? hadir.length : '…………') + ' orang</td></tr>' +
      '<tr><td></td><td>Jumlah peserta tidak hadir</td><td>:</td><td>' + (isiJumlah ? tidak.length : '…………') + ' orang</td></tr>' +
      '<tr><td></td><td>Nama peserta tidak hadir</td><td>:</td><td>' + (isiJumlah ? (tidak.length ? tidak.map(function (p) { return esc(p.nama) + ' (' + esc(p.rombel) + ')'; }).join(', ') : '-') : '……………………………………………………………') + '</td></tr>' +
      '<tr><td class="no-dok">2.</td><td colspan="3">Catatan selama pelaksanaan ujian:</td></tr>' +
      '<tr><td></td><td colspan="3"><div class="kotak-catatan' + (catatan ? ' berisi' : '') + '">' + (catatan ? esc(catatan) : titik) + '</div></td></tr></table>' +
      '<p class="paragraf-dok">Demikian berita acara ini dibuat dengan sesungguhnya untuk dapat dipergunakan sebagaimana mestinya.</p>' +
      '<p style="margin:4mm 0 2mm">Yang membuat berita acara:</p>' +
      '<table class="tabel-dok"><thead><tr><th style="width:9mm">No</th><th style="width:32mm">Jabatan</th><th>Nama</th><th style="width:44mm">NIP</th><th style="width:40mm">Tanda Tangan</th></tr></thead><tbody>' +
      '<tr><td class="tengah">1.</td><td>Pengawas</td><td>' + esc(s.pengawas || '') + '</td><td>' + esc(s.nip_pengawas || '') + '</td><td class="ttd-sel">1. ……………</td></tr>' +
      '<tr><td class="tengah">2.</td><td>Proktor/Teknisi</td><td></td><td></td><td class="ttd-sel" style="padding-left:16mm">2. ……………</td></tr></tbody></table>' +
      ttd([null, { atas: 'Mengetahui,', jabatan: 'Kepala Sekolah', nama: sek.kepsek, nip: sek.nip_kepsek }]) + '</div>';
  }

  /** W-29 Berita acara: kehadiran otomatis, pengawas menulis catatan kejadian, lalu mencetak. */
  PN.beritaAcara = function (idSesi) {
    PN.modal('<div class="modal-kepala"><h2>Berita acara</h2></div><div class="modal-isi" id="ba-isi"><div class="kerangka-muat"></div></div>' +
      '<div class="modal-kaki"><button class="btn btn-secondary" data-tutup>Tutup</button><button class="btn btn-secondary" data-simpan disabled>Simpan catatan</button><button class="btn btn-primary" data-cetak disabled>' + ikon('printer', 'ic-sm') + 'Cetak</button></div>', 'lebar');
    var data = null;
    PN.panggil('dokumen', { jenis: 'berita', id_sesi: idSesi }).then(function (r) {
      if (!r.ok) { $('ba-isi').innerHTML = '<div class="alert alert-danger">' + esc(r.pesan) + '</div>'; return; }
      data = r.data;
      var s = data.sesi, hadir = data.peserta.filter(function (p) { return p.kehadiran === 'Hadir'; }), tidak = data.peserta.filter(function (p) { return p.kehadiran === 'Tidak hadir'; });
      $('ba-isi').innerHTML = '<p><b>' + esc(s.nama_ujian) + '</b> · ' + esc(s.mapel) + ' · ' + esc(s.ruang) + ' · ' + PN.tanggal(s.mulai) + ' ' + PN.jam(s.mulai) + '–' + PN.jam(s.selesai) + '</p>' +
        (s.status !== 'Ditutup' ? '<div class="alert alert-warn">' + ikon('alert') + '<span>Sesi belum ditutup. Jumlah hadir dicetak sebagai titik-titik untuk diisi tangan; tutup sesi dulu agar terisi otomatis.</span></div>' : '') +
        '<div class="ringkas-impor" style="margin-top:12px"><div><b>' + data.peserta.length + '</b><span>terdaftar</span></div><div><b>' + hadir.length + '</b><span>hadir</span></div><div class="' + (tidak.length ? 'kuning' : '') + '"><b>' + tidak.length + '</b><span>tidak hadir</span></div></div>' +
        (tidak.length ? '<p class="kecil">Tidak hadir: ' + tidak.map(function (p) { return esc(p.nama) + ' (' + esc(p.rombel) + ')'; }).join(', ') + '</p>' : '') +
        '<label class="field"><span class="label">Catatan kejadian selama ujian</span><textarea class="input" id="ba-catatan" rows="5" placeholder="Contoh: Ujian berjalan tertib. Pukul 08.20 listrik padam 5 menit; peserta melanjutkan setelah listrik menyala.">' + esc(s.berita_acara) + '</textarea></label>';
      $('modal-isi').querySelector('[data-simpan]').disabled = false;
      $('modal-isi').querySelector('[data-cetak]').disabled = false;
    });
    $('modal-isi').onclick = function (e) {
      if (e.target.closest('[data-tutup]')) { PN.tutupModal(); return; }
      if (!data) return;
      var catatan = $('ba-catatan') ? $('ba-catatan').value.trim() : '';
      if (e.target.closest('[data-simpan]')) {
        PN.panggil('simpanBeritaAcara', { id_sesi: idSesi, catatan: catatan }).then(function (r) { if (r.ok) data.sesi.berita_acara = catatan; PN.toast(r.ok ? 'Catatan berita acara tersimpan.' : r.pesan, r.ok ? 'ok' : 'danger'); });
        return;
      }
      if (e.target.closest('[data-cetak]')) {
        // Simpan catatan hanya bila berubah (v1.2.6): mencetak ulang tidak menulis ke server dan tidak membuang simpanan daftar ujian
        if (catatan !== String(data.sesi.berita_acara || '')) { PN.panggil('simpanBeritaAcara', { id_sesi: idSesi, catatan: catatan }); data.sesi.berita_acara = catatan; }
        PN.cetak(htmlBerita(data.sekolah, data.sesi, data.peserta, catatan, false), 'Berita Acara ' + data.sesi.ruang);
      }
    };
  };

  // =========================================================================
  // W-27 Pengaturan
  // =========================================================================
  var SAKELAR = [['sakelar_baca_pdf_otomatis', 'Baca PDF otomatis', 'Mati: PDF langsung dibuka dalam mode Potong soal.'],
    ['sakelar_konversi_rumus', 'Konversi rumus Equation Editor', 'Mati: rumus ditulis $…$ atau soal dipotong dari PDF.'],
    ['sakelar_stimulus_dua_panel', 'Stimulus dua panel', 'Mati: stimulus tampil di atas soal seperti di HP.'],
    ['sakelar_analisis_butir', 'Analisis butir', 'Mati: analisis tidak dihitung saat verifikasi.'],
    ['sakelar_beranda_kepsek', 'Beranda kepala sekolah', 'Mati: menu kepala sekolah disembunyikan.'],
    ['sakelar_halaman_nilai', 'Halaman nilai siswa', 'Mati: nilai disampaikan lewat lembar hasil per siswa.']];
  var SUMBER_ERAPOR = { no: 'Nomor urut', nisn: 'NISN', nis: 'NIS', nama: 'Nama', rombel: 'Rombel', nilai: 'Nilai akhir (sesuai aturan remedial)', nilai_asli: 'Nilai ujian', nilai_remedial: 'Nilai remedial', mapel: 'Mapel', kosong: '(kolom kosong)' };
  var PROFIL_BAWAAN = [{ s: 'no', j: 'No' }, { s: 'nisn', j: 'NISN' }, { s: 'nama', j: 'Nama Peserta Didik' }, { s: 'nilai', j: 'Nilai' }];

  function halamanPengaturan() {
    PN.judul('Pengaturan');
    PN.konten().innerHTML = '<div id="pt-isi"><div class="kerangka-muat"></div></div>';
    PN.panggil('pengaturan', {}).then(function (r) {
      if (!r.ok) { galatHalaman(r.pesan); return; }
      var v = r.data.nilai;
      var profil = []; try { profil = JSON.parse(v.profil_ekspor_erapor || '[]'); } catch (e) { profil = []; }
      if (!Array.isArray(profil) || !profil.length) profil = PROFIL_BAWAAN.slice();
      var f = function (k, label, tipe, hint, attr) {
        return '<label class="field"><span class="label">' + label + '</span><input class="input" data-k="' + k + '" type="' + (tipe || 'text') + '" value="' + esc(v[k]) + '"' + (attr || '') + '>' + (hint ? '<span class="hint">' + esc(hint) + '</span>' : '') + '</label>';
      };
      var fLogo = function (k, label, hint) {
        return '<div class="field"><span class="label">' + label + '</span><div class="logo-isian"><div class="logo-pratinjau" id="lg-' + k + '">' + (gambarSah(v[k]) ? '<img src="' + esc(v[k]) + '" alt="">' : '<span>Belum ada</span>') + '</div>' +
          '<div class="baris-aksi"><label class="btn btn-secondary btn-sm">' + ikon('upload', 'ic-sm') + 'Unggah gambar<input type="file" accept="image/png,image/jpeg,image/webp" hidden data-logo-file="' + k + '"></label>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-logo-hapus="' + k + '">Hapus</button></div><input type="hidden" data-k="' + k + '" value="' + esc(v[k]) + '"></div><span class="hint">' + esc(hint) + '</span></div>';
      };
      $('pt-isi').innerHTML = '<section class="kartu-blok" style="padding:20px"><h2 style="font-size:17px;margin-bottom:14px">Identitas sekolah</h2><div class="grid-form">' +
        f('nama_sekolah', 'Nama sekolah') + f('npsn', 'NPSN') + f('alamat', 'Alamat', '', 'Mis. Jl. Pendidikan No. 1, Kecamatan …') + f('kabupaten', 'Kabupaten/kota') + f('provinsi', 'Provinsi') +
        f('kepsek_nama', 'Nama kepala sekolah') + f('kepsek_nip', 'NIP kepala sekolah') + f('tahun_pelajaran', 'Tahun pelajaran') +
        '<label class="field"><span class="label">Semester</span><select class="input" data-k="semester"><option' + (v.semester === 'Ganjil' ? ' selected' : '') + '>Ganjil</option><option' + (v.semester === 'Genap' ? ' selected' : '') + '>Genap</option></select></label>' +
        '</div></section>' +
        '<section class="kartu-blok" style="padding:20px"><h2 style="font-size:17px;margin-bottom:6px">Kop dokumen &amp; logo</h2><p class="muted kecil" style="margin:0 0 14px">Dipakai di kartu peserta, daftar hadir, jadwal pengawas, berita acara, dan laporan nilai.</p><div class="grid-form">' +
        f('kop_instansi', 'Baris kop 1 (instansi)', '', 'Kosongkan untuk dibuat dari kabupaten, mis. PEMERINTAH KABUPATEN …', ' placeholder="PEMERINTAH KABUPATEN …"') +
        f('kop_dinas', 'Baris kop 2 (dinas)', '', 'Boleh kosong.', ' placeholder="DINAS PENDIDIKAN DAN KEBUDAYAAN"') +
        f('kontak', 'Kontak di kop', '', 'Boleh kosong.', ' placeholder="Telp. (0752) … · Email: … · Kode Pos …"') +
        f('tempat_ttd', 'Tempat tanda tangan', '', 'Kosongkan untuk memakai nama kabupaten.', ' placeholder="Nama kecamatan/kota"') +
        fLogo('logo_kiri', 'Logo kiri kop (pemda)', 'PNG/JPG; dikecilkan otomatis. Boleh kosong.') +
        fLogo('logo', 'Logo sekolah', 'Tampil di layar masuk dan kanan kop (kiri bila logo pemda kosong).') +
        '</div><div id="pt-kop-contoh" class="kop-contoh"></div></section>' +
        '<section class="kartu-blok" style="padding:20px"><h2 style="font-size:17px;margin-bottom:14px">Tampilan</h2><div class="grid-form">' +
        '<label class="field"><span class="label">Warna utama</span><input class="input" type="color" data-k="warna_utama" value="' + esc(v.warna_utama || '#1E3A8A') + '" style="height:44px;padding:4px"></label>' +
        '<label class="field"><span class="label">Motif layar masuk</span><select class="input" data-k="motif_layar_masuk"><option value="polos">Polos</option><option value="songket"' + (v.motif_layar_masuk === 'songket' ? ' selected' : '') + '>Songket</option></select></label></div></section>' +
        '<section class="kartu-blok" style="padding:20px"><h2 style="font-size:17px;margin-bottom:14px">Pelaksanaan ujian</h2><div class="grid-form">' +
        f('masa_tenggang_menit', 'Masa tenggang pengumpulan (menit)', 'number', 'Pengumpulan terlambat masih diterima selama ini.') +
        f('masa_sanggah_hari', 'Masa sanggah (hari)', 'number', 'Rekaman Jawaban dihapus setelah ini, dihitung dari publikasi nilai.') +
        f('batas_karakter_esai', 'Batas karakter jawaban esai', 'number') + f('batas_sering_keluar', 'Batas "sering keluar halaman"', 'number') +
        f('jeda_kumpul_detik', 'Jeda acak pengumpulan otomatis (detik)', 'number') + f('sinkron_min_detik', 'Sinkron tercepat (detik)', 'number') + f('sinkron_maks_detik', 'Sinkron terlama (detik)', 'number') +
        '<div class="field"><label class="sakelar"><input type="checkbox" data-k="sakelar_kunci_keluar"' + (v.sakelar_kunci_keluar === '1' ? ' checked' : '') + '><i></i>Kunci layar siswa setelah batas keluar halaman</label>' +
        '<span class="hint">Setiap kali mencapai batas di atas (3, 6, 9, …), layar ujian siswa berhenti dan baru terbuka bila pengawas mengetik PIN di perangkat siswa. PIN tampil di Panel Pengawas. Waktu ujian tetap berjalan. Berlaku untuk siswa yang masuk ruang setelah disimpan.</span></div>' +
        '</div></section>' +
        '<section class="kartu-blok" style="padding:20px"><h2 style="font-size:17px;margin-bottom:6px">Sakelar fitur</h2><p class="muted kecil" style="margin:0 0 14px">Matikan sementara fitur pendukung yang bermasalah menjelang ujian; jalur cadangannya otomatis dipakai.</p><div class="grid-form">' +
        SAKELAR.map(function (s) { return '<div class="field"><label class="sakelar"><input type="checkbox" data-k="' + s[0] + '"' + (v[s[0]] === '1' ? ' checked' : '') + '><i></i>' + s[1] + '</label><span class="hint">' + s[2] + '</span></div>'; }).join('') + '</div></section>' +
        '<section class="kartu-blok" style="padding:20px"><h2 style="font-size:17px;margin-bottom:6px">Ekspor e-Rapor</h2><p class="muted kecil" style="margin:0 0 14px">Urutan dan nama kolom file Excel per rombel dan mapel. Sesuaikan dengan format impor nilai e-Rapor SMP yang dipakai sekolah.</p>' +
        '<label class="field" style="max-width:420px"><span class="label">Nilai yang diekspor bila ada remedial</span><select class="input" data-k="aturan_nilai_remedial">' +
        [['remedial', 'Nilai remedial'], ['tertinggi', 'Nilai tertinggi (ujian atau remedial)'], ['kkm', 'Nilai remedial, paling tinggi sama dengan batas tuntas']].map(function (o) { return '<option value="' + o[0] + '"' + (v.aturan_nilai_remedial === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
        '<div id="pt-profil"></div><button class="btn btn-ghost btn-sm" id="pt-tambah-kolom">' + ikon('plus', 'ic-sm') + 'Tambah kolom</button></section>' +
        '<section class="kartu-blok" style="padding:20px"><h2 style="font-size:17px;margin-bottom:6px">Cadangan, arsip &amp; alat</h2><p class="muted kecil" style="margin:0 0 14px">Cadangan harian, arsip per semester, data contoh, dan impor dari versi lama ada di menu tersendiri.</p>' +
        '<a class="btn btn-secondary" href="#/arsip">' + ikon('archive', 'ic-sm') + 'Buka Arsip &amp; Cadangan</a></section>' +
        '<div class="bilah-simpan"><span class="teks" id="pt-status"></span><button class="btn btn-primary" id="pt-simpan">' + ikon('check', 'ic-sm') + 'Simpan pengaturan</button></div>';
      function renderProfil() {
        $('pt-profil').innerHTML = profil.map(function (k, i) {
          return '<div class="baris-opsi" style="grid-template-columns:30px 1fr 1fr auto"><span class="no muted tebal">' + (i + 1) + '</span><select class="input" data-p="' + i + '" data-pk="s">' + Object.keys(SUMBER_ERAPOR).map(function (s) { return '<option value="' + s + '"' + (k.s === s ? ' selected' : '') + '>' + SUMBER_ERAPOR[s] + '</option>'; }).join('') + '</select>' +
            '<input class="input" data-p="' + i + '" data-pk="j" value="' + esc(k.j) + '" placeholder="Judul kolom"><span class="baris-aksi"><button class="tombol-ikon" data-naik="' + i + '"' + (i ? '' : ' disabled') + '>' + ikon('up', 'ic-sm') + '</button><button class="tombol-ikon bahaya" data-hapus="' + i + '"' + (profil.length > 1 ? '' : ' disabled') + '>' + ikon('trash', 'ic-sm') + '</button></span></div>';
        }).join('');
      }
      renderProfil();
      $('pt-profil').onchange = $('pt-profil').oninput = function (e) { var x = e.target; if (x.hasAttribute('data-p')) profil[Number(x.getAttribute('data-p'))][x.getAttribute('data-pk')] = x.value; };
      $('pt-profil').onclick = function (e) {
        var n = e.target.closest('[data-naik]'), h = e.target.closest('[data-hapus]');
        if (n) { var i = Number(n.getAttribute('data-naik')); profil.splice(i - 1, 0, profil.splice(i, 1)[0]); renderProfil(); }
        if (h) { profil.splice(Number(h.getAttribute('data-hapus')), 1); renderProfil(); }
      };
      $('pt-tambah-kolom').onclick = function () { profil.push({ s: 'kosong', j: '' }); renderProfil(); };
      // Pratinjau kop langsung saat identitas diubah
      var kopContoh = function () {
        var n = {}; $('pt-isi').querySelectorAll('[data-k]').forEach(function (x) { n[x.getAttribute('data-k')] = x.value; });
        $('pt-kop-contoh').innerHTML = '<span class="label">Pratinjau kop</span><div class="kertas">' + kopSekolah({ nama: n.nama_sekolah, npsn: n.npsn, alamat: n.alamat, kabupaten: n.kabupaten, provinsi: n.provinsi,
          logo: n.logo, logo_kiri: n.logo_kiri, kop_instansi: n.kop_instansi, kop_dinas: n.kop_dinas, kontak: n.kontak }) + '</div>';
      };
      kopContoh();
      $('pt-isi').addEventListener('input', function (e) { if (e.target.closest('[data-k]')) kopContoh(); });
      $('pt-isi').addEventListener('change', function (e) {
        var inp = e.target.closest('[data-logo-file]'); if (!inp || !inp.files[0]) return;
        var k = inp.getAttribute('data-logo-file');
        kecilkanLogo(inp.files[0]).then(function (url) {
          $('pt-isi').querySelector('[data-k="' + k + '"]').value = url;
          $('lg-' + k).innerHTML = '<img src="' + url + '" alt="">'; kopContoh();
          PN.toast('Logo siap. Tekan Simpan pengaturan.', 'ok');
        }, function (er) { PN.toast(er.message, 'danger'); });
        inp.value = '';
      });
      $('pt-isi').addEventListener('click', function (e) {
        var h = e.target.closest('[data-logo-hapus]'); if (!h) return;
        var k = h.getAttribute('data-logo-hapus');
        $('pt-isi').querySelector('[data-k="' + k + '"]').value = ''; $('lg-' + k).innerHTML = '<span>Belum ada</span>'; kopContoh();
      });
      $('pt-simpan').onclick = function () {
        var nilai = {};
        $('pt-isi').querySelectorAll('[data-k]').forEach(function (x) { nilai[x.getAttribute('data-k')] = x.type === 'checkbox' ? (x.checked ? '1' : '0') : x.value.trim(); });
        nilai.profil_ekspor_erapor = JSON.stringify(profil.filter(function (k) { return k.j || k.s === 'kosong'; }));
        var b = $('pt-simpan'); b.disabled = true;
        PN.panggil('simpanPengaturan', { nilai: nilai }).then(function (x) {
          b.disabled = false;
          if (!x.ok) { PN.toast(x.pesan, 'danger', 6000); return; }
          PN.toast('Pengaturan disimpan.', 'ok');
          try { localStorage.removeItem('cbt_info'); } catch (e) { /* abaikan */ }
          PN.segarkanBoot();
        });
      };
    });
  }

  // =========================================================================
  // Arsip & Cadangan (v1.1): arsip per semester, cadangan harian, alat operator
  // =========================================================================
  function halamanArsip() {
    PN.judul('Arsip & Cadangan');
    PN.konten().innerHTML = PN.bannerMode() +
      '<div class="kepala-bagian"><div><h2>Arsip per semester</h2><p>Setelah semua ujian satu semester selesai dan masa sanggahnya lewat, pindahkan datanya ke arsip agar database tetap ringan.</p></div></div>' +
      '<div id="ar-periode"><div class="kartu-blok" style="padding:20px"><div class="kerangka-muat"></div></div></div>' +
      '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Arsip tersimpan</h2><p>Setiap arsip adalah satu Google Sheets di folder Drive <b>Arsip</b>. Unduh Excel bila perlu dibuka di komputer lain.</p></div><span id="ar-folder"></span></div><div id="ar-daftar"><div style="padding:20px"><div class="kerangka-muat"></div></div></div></section>' +
      '<section class="kartu-blok"><div class="kartu-blok-kepala"><div><h2>Cadangan harian</h2><p>Setiap malam (pukul 01.00–02.00) server menyalin seluruh database ke folder Drive <b>Cadangan</b>. Hanya 14 salinan terbaru yang disimpan (± 2 minggu). Salinan ini dipakai bila ada data yang terhapus atau rusak.</p></div>' +
      '<button class="btn btn-secondary" id="ar-cadangkan">' + ikon('download', 'ic-sm') + 'Cadangkan sekarang</button></div><div id="ar-cadangan"><div style="padding:20px"><div class="kerangka-muat"></div></div></div></section>' +
      '<section class="kartu-blok"><details class="alat-lanjut"><summary><div><h2>Alat lanjutan</h2><p>Data contoh, kosongkan cache, impor dari versi lama, dan alamat database.</p></div>' + ikon('chev-d') + '</summary><div id="ar-alat" class="alat-isi"><div class="kerangka-muat"></div></div></details></section>';
    muatArsip();
    muatAlat();
    $('ar-cadangkan').onclick = function () {
      var b = this; b.disabled = true; b.innerHTML = '<span class="putar"></span>Membuat cadangan…';
      PN.panggil('cadangkan', {}, { timeout: 180000 }).then(function (x) {
        b.disabled = false; b.innerHTML = ikon('download', 'ic-sm') + 'Cadangkan sekarang';
        PN.toast(x.ok ? 'Cadangan dibuat: ' + x.data.nama : x.pesan, x.ok ? 'ok' : 'danger', 6000);
        if (x.ok) muatAlat();
      });
    };
  }

  function muatArsip() {
    PN.panggil('daftarArsip', {}, { timeout: 120000 }).then(function (r) {
      if (!$('ar-periode')) return;
      if (!r.ok) { $('ar-periode').innerHTML = '<div class="alert alert-warn">' + ikon('alert') + '<span>' + esc(r.pesan) + '</span></div>'; $('ar-daftar').innerHTML = ''; return; }
      var d = r.data;
      $('ar-folder').innerHTML = d.folder ? '<a class="btn btn-ghost btn-sm" href="' + esc(d.folder) + '" target="_blank" rel="noopener">' + ikon('file', 'ic-sm') + 'Buka folder Arsip</a>' : '';
      $('ar-periode').innerHTML = !d.periode.length ? '<section class="kartu-blok"><div class="kosong-isi">' + ikon('archive') + '<p><b>Belum ada ujian.</b></p></div></section>' :
        d.periode.map(function (g) {
          return '<section class="kartu-blok kartu-periode"><div class="kartu-blok-kepala"><div><h2>Semester ' + esc(g.label) + '</h2><p>' + g.siap.length + ' ujian siap diarsipkan' + (g.belum.length ? ' · ' + g.belum.length + ' belum bisa' : '') + '</p></div>' +
            (g.siap.length ? '<button class="btn btn-primary" data-arsipkan="' + esc(g.kunci) + '">' + ikon('archive', 'ic-sm') + 'Arsipkan semester ini</button>' : '<span class="pill pill-idle">Belum ada yang siap</span>') + '</div>' +
            '<div class="periode-isi">' +
            (g.siap.length ? '<div><p class="label">Siap diarsipkan</p><ul class="daftar-ringkas">' + g.siap.map(function (u) {
              return '<li><span class="pill pill-ok">' + ikon('check', 'ic-sm') + '</span><div><b>' + esc(u.nama) + '</b><small>' + esc(u.mapel || '-') + ' · ' + esc(u.jenis) + ' · ' + PN.tanggal(u.tanggal) + ' · ' + u.nilai + ' nilai</small></div></li>';
            }).join('') + '</ul></div>' : '') +
            (g.belum.length ? '<div><p class="label">Belum bisa diarsipkan</p><ul class="daftar-ringkas">' + g.belum.map(function (u) {
              return '<li><span class="pill pill-warn">' + ikon('clock', 'ic-sm') + '</span><div><b>' + esc(u.nama) + '</b><small>' + esc(u.alasan) + '</small></div></li>';
            }).join('') + '</ul></div>' : '') + '</div></section>';
        }).join('');
      $('ar-daftar').innerHTML = !d.arsip.length ? '<div class="kosong-isi">' + ikon('archive') + '<p><b>Belum ada arsip.</b></p><p>Arsip pertama biasanya dibuat setelah semester ganjil selesai.</p></div>' :
        '<table class="tabel tabel-ringkas tabel-responsif"><thead><tr><th>Semester</th><th>Dibuat</th><th class="kanan">Ujian</th><th class="kanan">Nilai</th><th></th></tr></thead><tbody>' +
        d.arsip.map(function (a) {
          return '<tr><td class="utama-sel"><b>' + esc(a.label) + '</b><span class="sub">oleh ' + esc(a.oleh || '-') + '</span></td><td data-l="Dibuat">' + PN.tanggalJam(a.dibuat) + '</td>' +
            '<td class="kanan tnum" data-l="Ujian">' + a.ujian + '</td><td class="kanan tnum" data-l="Nilai">' + a.nilai + '</td>' +
            '<td class="aksi"><button class="btn btn-secondary btn-sm" data-unduh-arsip="' + esc(a.id) + '">' + ikon('download', 'ic-sm') + 'Unduh Excel</button>' +
            '<a class="btn btn-ghost btn-sm" href="' + esc(a.url) + '" target="_blank" rel="noopener">Buka</a></td></tr>';
        }).join('') + '</tbody></table>';
      $('ar-periode').onclick = function (e) { var b = e.target.closest('[data-arsipkan]'); if (b) arsipkan(b.getAttribute('data-arsipkan'), b); };
      $('ar-daftar').onclick = function (e) { var b = e.target.closest('[data-unduh-arsip]'); if (b) unduhArsip(b.getAttribute('data-unduh-arsip'), b); };
    });
  }

  function arsipkan(kunci, tombol) {
    tombol.disabled = true; var lama = tombol.innerHTML; tombol.innerHTML = '<span class="putar"></span>Memeriksa…';
    PN.panggil('arsipkan', { periode: kunci, pindai: true }, { timeout: 120000 }).then(function (r) {
      tombol.disabled = false; tombol.innerHTML = lama;
      if (!r.ok) { PN.toast(r.pesan, 'danger', 7000); return; }
      var d = r.data, j = d.jumlah;
      PN.modal('<div class="modal-kepala"><h2>Arsipkan semester ' + esc(d.label) + '?</h2><p>Data berikut disalin ke spreadsheet arsip, diperiksa ulang, lalu dihapus dari database utama.</p></div><div class="modal-isi">' +
        '<ul class="daftar-jumlah">' +
        [['Ujian', j.Ujian], ['Sesi', j.Sesi], ['Daftar peserta sesi', j.PesertaSesi], ['Nilai', j.Nilai], ['Nilai esai', j.KoreksiEsai], ['Analisis butir', j.AnalisisButir], ['Log aktivitas semester ini', j.LogAudit]].map(function (x) {
          return '<li><span>' + x[0] + '</span><b class="tnum">' + x[1] + ' baris</b></li>';
        }).join('') + '</ul>' +
        (d.paket && d.paket.length ? '<div class="kotak-paket-arsip" style="margin-top:14px"><p class="label">Paket ujian yang hanya dipakai semester ini (' + d.paket.length + ')</p>' +
          '<p class="kecil abu">' + d.paket.slice(0, 6).map(function (p) { return esc(p.nama); }).join(', ') + (d.paket.length > 6 ? ', dan ' + (d.paket.length - 6) + ' lainnya' : '') + '</p>' +
          '<label class="sakelar" style="margin-top:6px"><input type="checkbox" id="ar-hapus-paket" checked><i></i><span>Hapus juga paket-paket ini</span></label>' +
          '<p class="kecil abu" style="margin-top:4px">Salinan soalnya tetap tersimpan di file arsip. Bila tidak dicentang, paket dikembalikan ke <b>Draf</b> agar bisa dikunci ulang saat dipakai lagi.</p></div>' : '') +
        '<div class="alert alert-info" style="margin-top:14px">' + ikon('info') + '<span>Bank soal, peserta, guru, dan pengaturan <b>tidak</b> ikut diarsipkan. Soal di bank soal tetap ada untuk dipakai lagi; guru bisa menghapusnya sendiri dari menu Bank Soal. Setelah diarsipkan, nilai semester ini tidak lagi tampil di beranda siswa, tetapi tetap bisa diunduh dari arsip.</span></div>' +
        (d.belum.length ? '<div class="alert alert-warn" style="margin-top:10px">' + ikon('alert') + '<span>' + d.belum.length + ' ujian lain di semester ini belum siap dan tidak ikut diarsipkan sekarang.</span></div>' : '') +
        '</div><div class="modal-kaki"><button class="btn btn-secondary" data-batal>Batal</button><button class="btn btn-primary" data-ok>' + ikon('archive', 'ic-sm') + 'Arsipkan</button></div>', 'lebar');
      $('modal-isi').onclick = function (e) {
        if (e.target.closest('[data-batal]')) { PN.tutupModal(); return; }
        var ok = e.target.closest('[data-ok]'); if (!ok) return;
        var cekPaket = $('ar-hapus-paket');
        ok.disabled = true; ok.innerHTML = '<span class="putar"></span>Mengarsipkan… (bisa 1–3 menit)';
        PN.panggil('arsipkan', { periode: kunci, hapusPaket: !!(cekPaket && cekPaket.checked) }, { timeout: 330000 }).then(function (x) {
          if (!x.ok) { ok.disabled = false; ok.innerHTML = ikon('archive', 'ic-sm') + 'Arsipkan'; PN.toast(x.pesan, 'danger', 8000); return; }
          PN.modal('<div class="modal-kepala"><h2>Arsip ' + esc(x.data.label) + ' selesai</h2><p>' + x.data.jumlah.Ujian + ' ujian dan ' + x.data.jumlah.Nilai + ' nilai dipindahkan ke arsip.' +
            (x.data.paket ? ' ' + x.data.paket + ' paket ' + (x.data.paketDihapus ? 'dihapus' : 'dikembalikan ke Draf') + '.' : '') + '</p></div>' +
            '<div class="modal-kaki"><a class="btn btn-secondary" href="' + esc(x.data.url) + '" target="_blank" rel="noopener">Buka arsip</a><button class="btn btn-primary" data-tutup>Selesai</button></div>');
          $('modal-isi').onclick = function (ev) { if (ev.target.closest('[data-tutup]')) PN.tutupModal(); };
          PN.segarkanBoot(); muatArsip();
        });
      };
    });
  }

  function unduhArsip(id, tombol) {
    tombol.disabled = true;
    Promise.all([PN.panggil('bacaArsip', { id: id }, { timeout: 120000 }), API.muatSkrip('./js/xlsx.js')]).then(function (h) {
      tombol.disabled = false;
      var r = h[0];
      if (!r.ok) { PN.toast(r.pesan, 'danger', 7000); return; }
      return XLSX.tulis(r.data.lembar.map(function (l) { return { nama: l.nama, baris: l.baris.length ? l.baris : [['(kosong)']] }; })).then(function (b) {
        API.unduh(b, 'Arsip_CBT_' + r.data.label.replace(/[^\w]+/g, '_') + '.xlsx');
      });
    }, function () { tombol.disabled = false; PN.toast('Gagal memuat pengolah Excel. Periksa koneksi.', 'danger'); });
  }

  // v1.2.4: info cadangan & alat tampil seketika dari memori saat halaman dibuka lagi, lalu diperbarui (hanya di memori)
  function muatAlat() {
    PN.muat('alat', 'alatAdmin', { aksi: 'info' }, function (d, c, g) { tampilAlat(d ? { ok: true, data: d } : (g || { ok: false, pesan: 'Gagal memuat.' })); }, { simpan: false });
  }
  function tampilAlat(r) {
    (function () {
      if (!$('ar-cadangan')) return;
      if (!r.ok) { $('ar-cadangan').innerHTML = '<div class="kosong-isi"><p>' + esc(r.pesan) + '</p></div>'; $('ar-alat').innerHTML = ''; return; }
      var d = r.data;
      $('ar-cadangan').innerHTML = !d.cadangan.length ? '<div class="kosong-isi">' + ikon('download') + '<p><b>Belum ada cadangan.</b></p><p>Cadangan pertama dibuat otomatis malam ini, atau tekan Cadangkan sekarang.</p></div>' :
        '<ul class="daftar-ringkas" style="padding:6px 22px 18px">' + d.cadangan.slice(0, 5).map(function (c, i) {
          return '<li><span class="pill ' + (i ? 'pill-idle' : 'pill-ok') + '">' + ikon('check', 'ic-sm') + '</span><div><b>' + PN.tanggalJam(c.t) + '</b><small>' + esc(c.nama) + (i ? '' : ' · terbaru') + '</small></div></li>';
        }).join('') + '</ul>';
      $('ar-alat').innerHTML =
        '<div class="alat-baris"><div><b>Alamat database</b><small>Spreadsheet tempat semua data tersimpan. Jangan mengubah nama kolom di dalamnya.</small></div><div class="baris-aksi">' +
          (d.database ? '<a class="btn btn-secondary btn-sm" href="' + esc(d.database) + '" target="_blank" rel="noopener">Buka database</a>' : '') +
          (d.folder ? '<a class="btn btn-ghost btn-sm" href="' + esc(d.folder) + '" target="_blank" rel="noopener">Buka folder Drive</a>' : '') + '</div></div>' +
        '<div class="alat-baris"><div><b>Data contoh</b><small>' + (d.data_contoh ? 'Sudah dibuat. Hapus barisnya di database sebelum dipakai sungguhan.' : '2 rombel, 64 siswa fiktif, 2 guru, 11 soal, dan 2 sesi hari ini untuk latihan.') + '</small></div>' +
          '<button class="btn btn-secondary btn-sm" id="al-contoh"' + (d.data_contoh ? ' disabled' : '') + '>Buat data contoh</button></div>' +
        '<div class="alat-baris"><div><b>Kosongkan cache</b><small>Pakai bila data di layar tidak sesuai dengan isi spreadsheet setelah diubah langsung di Google Sheets.</small></div><button class="btn btn-secondary btn-sm" id="al-cache">Kosongkan cache</button></div>' +
        '<div class="alat-baris kolom"><div><b>Impor dari versi lama</b><small>Ambil peserta, guru, bank soal, dan data lain dari spreadsheet Digital CBT versi sebelumnya. Spreadsheet lama hanya dibaca. Aman diulang.</small></div>' +
          '<div class="baris-aksi" style="width:100%"><input class="input" id="al-sumber" placeholder="Tempel alamat spreadsheet lama (https://docs.google.com/…)" style="flex:1;min-width:220px"><button class="btn btn-secondary" id="al-pindai">Pindai dulu</button></div><div id="al-hasil"></div></div>' +
        '<p class="muted kecil" style="margin:6px 0 0">Versi aplikasi dan catatan kecepatan ada di menu <a href="#/akun">Akun Saya → Tentang aplikasi</a>.</p>';
      $('al-contoh').onclick = function () {
        var b = this;
        PN.konfirmasi('Buat data contoh?', '<p>Akan dibuat 2 rombel, 64 siswa fiktif, 2 guru, 11 soal, satu paket, dan 2 sesi hari ini. Cocok untuk latihan sebelum data sungguhan diimpor.</p>', 'Buat').then(function (ya) {
          if (!ya) return;
          b.disabled = true; b.innerHTML = '<span class="putar"></span>Membuat…';
          PN.panggil('alatAdmin', { aksi: 'contoh' }, { timeout: 300000 }).then(function (x) {
            b.innerHTML = 'Buat data contoh';
            if (!x.ok) { b.disabled = false; PN.toast(x.pesan, 'danger', 7000); return; }
            PN.modal('<div class="modal-kepala"><h2>' + esc(x.data.judul) + '</h2></div><div class="modal-isi"><pre class="pesan-pre">' + esc(x.data.pesan) + '</pre></div><div class="modal-kaki"><button class="btn btn-primary" data-tutup>Selesai</button></div>', 'lebar');
            $('modal-isi').onclick = function (e) { if (e.target.closest('[data-tutup]')) PN.tutupModal(); };
            PN.segarkanBoot(); muatAlat();
          });
        });
      };
      $('al-cache').onclick = function () {
        var b = this; b.disabled = true;
        PN.panggil('alatAdmin', { aksi: 'cache' }).then(function (x) { b.disabled = false; PN.toast(x.ok ? x.data.pesan : x.pesan, x.ok ? 'ok' : 'danger', 6000); });
      };
      $('al-pindai').onclick = function () {
        var src = $('al-sumber').value.trim(), b = this;
        if (!src) { PN.toast('Tempel alamat spreadsheet versi lama.', 'warn'); return; }
        b.disabled = true; b.innerHTML = '<span class="putar"></span>Memindai…';
        PN.panggil('imporVersiLama', { sumber: src, tulis: false }, { timeout: 300000 }).then(function (x) {
          b.disabled = false; b.textContent = 'Pindai dulu';
          if (!x.ok) { $('al-hasil').innerHTML = '<div class="alert alert-danger" style="margin-top:10px">' + ikon('alert') + '<span>' + esc(x.pesan) + '</span></div>'; return; }
          $('al-hasil').innerHTML = '<div class="alert alert-info" style="margin-top:10px">' + ikon('info') + '<span><b>Hasil pindai: ' + esc(x.data.nama) + '</b></span></div><pre class="pesan-pre">' + esc(x.data.laporan) + '</pre>' +
            '<button class="btn btn-primary" id="al-tulis">Tulis data ini ke database</button>';
          $('al-tulis').onclick = function () {
            var t = this; t.disabled = true; t.innerHTML = '<span class="putar"></span>Mengimpor…';
            PN.panggil('imporVersiLama', { sumber: src, tulis: true }, { timeout: 330000 }).then(function (y) {
              t.disabled = false; t.textContent = 'Tulis data ini ke database';
              if (!y.ok) { PN.toast(y.pesan, 'danger', 8000); return; }
              $('al-hasil').innerHTML = '<div class="alert alert-ok" style="margin-top:10px">' + ikon('check-c') + '<span><b>Impor selesai.</b> Boleh diulang tepat sebelum pindah versi untuk mengambil data terbaru.</span></div><pre class="pesan-pre">' + esc(y.data.laporan) + '</pre>';
              PN.segarkanBoot();
            });
          };
        });
      };
    })();
  }

  PN.daftar('peserta', halamanPeserta);
  PN.daftar('staf', halamanStaf);
  PN.daftar('jadwal', halamanJadwal);
  PN.daftar('kesiapan', halamanKesiapan);
  PN.daftar('cetak', halamanCetak);
  PN.daftar('pengaturan', halamanPengaturan);
  PN.daftar('arsip', halamanArsip);
  window.MADMIN = { pillStatusUjian: pillStatusUjian, kopSekolah: kopSekolah, judulDok: judulDok, ttd: ttd, tempatTtd: tempatTtd, tanggalId: tanggalId, PROFIL_BAWAAN: PROFIL_BAWAAN };
})();
