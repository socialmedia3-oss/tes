const judgementGaps = [
    {
        title: 'Kesesuaian Klaim Manfaat Produk',
        expectation: 'Audiens berharap ulasan menegaskan manfaat Skintific secara jelas dan terukur.',
        reality: 'Setelah menonton, audiens menilai klaim manfaat masih subjektif atau kurang bukti.',
        implication: 'Gap ini menunjukkan kebutuhan data pendukung atau demonstrasi lebih detail.'
    },
    {
        title: 'Konsistensi Pengalaman Pribadi',
        expectation: 'Audiens menganggap pengalaman Tasya Farasya konsisten dengan kebanyakan pengguna.',
        reality: 'Penilaian aktual menemukan pengalaman pribadi terasa terlalu personal/unik.',
        implication: 'Persepsi kredibilitas turun bila audiens sulit memetakan pengalaman ke diri sendiri.'
    },
    {
        title: 'Transparansi Sponsorship',
        expectation: 'Audiens berharap keterbukaan penuh terkait kerja sama dengan brand.',
        reality: 'Beberapa audiens merasa disclosure tidak cukup eksplisit.',
        implication: 'Gap ini memunculkan keraguan atas objektivitas rekomendasi.'
    },
    {
        title: 'Kesesuaian Harga vs Nilai',
        expectation: 'Review diharapkan memvalidasi bahwa harga Skintific sebanding dengan kualitas.',
        reality: 'Sebagian audiens menilai harga masih lebih tinggi dibanding manfaat yang dirasakan.',
        implication: 'Gap menandakan perlunya pembahasan value for money yang lebih rinci.'
    },
    {
        title: 'Kedalaman Penjelasan Kandungan',
        expectation: 'Audiens ingin penjelasan komposisi aktif dan fungsi tiap kandungan.',
        reality: 'Penilaian aktual merasa penjelasan kandungan masih general atau kurang ilmiah.',
        implication: 'Gap ini bisa diukur lewat indikator expertise/kredibilitas ahli.'
    },
    {
        title: 'Kesesuaian dengan Masalah Kulit Audiens',
        expectation: 'Audiens berharap ulasan memetakan produk ke masalah kulit yang spesifik.',
        reality: 'Setelah menonton, audiens merasa rekomendasi masih terlalu umum.',
        implication: 'Gap memperlihatkan kebutuhan segmentasi audiens dalam konten.'
    }
];

const gapPanel = document.getElementById('gapPanel');

const renderGap = (gap) => {
    const card = document.createElement('article');
    card.className = 'gap-card';
    card.innerHTML = `
        <h3>${gap.title}</h3>
        <div class="gap-row">
            <span class="tag expectation">Ekspektasi</span>
            <p>${gap.expectation}</p>
        </div>
        <div class="gap-row">
            <span class="tag reality">Penilaian Aktual</span>
            <p>${gap.reality}</p>
        </div>
        <div class="gap-row">
            <span class="tag implication">Implikasi Riset</span>
            <p>${gap.implication}</p>
        </div>
    `;
    gapPanel.appendChild(card);
};

judgementGaps.forEach(renderGap);
