import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWebContent } from '../engine/webValidator';

const dimensions = ['correctness', 'neatness', 'efficiency', 'maintainability', 'communication'] as const;

test('an empty semantic shell cannot pass from layout declarations alone', () => {
  const html = '<header></header><main></main><footer></footer>';
  const css = '.navbar { display: flex; } .cards { display: grid; } @media (max-width: 600px) { }';
  const result = validateWebContent(html, css, {
    requireSemantic: true,
    requireFlexbox: true,
    requireGrid: true,
    minMediaQueries: 1,
  });

  assert.equal(result.passed, false);
  for (const dimension of dimensions) assert.equal(result.score[dimension], 0);
  assert.ok(result.feedback.some((message) => /kosong/i.test(message)));
  assert.ok(result.feedback.some((message) => /@media/i.test(message)));
});

test('repeated gibberish receives no credit for semantic markup', () => {
  const html = '<header><h1>qwertyuiop</h1></header><main><p>qwertyuiop asdfghjkl zxcvbnm qwertyuiop asdfghjkl zxcvbnm qwertyuiop asdfghjkl</p></main><footer><p>qwertyuiop asdfghjkl zxcvbnm</p></footer>';
  const result = validateWebContent(html, '.page { display: flex; }', { requireSemantic: true });

  assert.equal(result.passed, false);
  assert.equal(result.score.total, 0);
  assert.ok(result.feedback.some((message) => /repetitif|gibberish/i.test(message)));
});

test('every image must have an alt attribute, not just the first image', () => {
  const html = '<header><h1>Galeri Tim</h1></header><main><img src="sari.png" alt="Sari sedang presentasi"><img src="dimas.png"><img src="maya.png" alt=""></main><footer><p>Dokumentasi kantor 2026</p></footer>';
  const result = validateWebContent(html, 'img { max-width: 100%; }', { requireImgAlt: true });

  assert.equal(result.passed, false);
  assert.ok(result.feedback.some((message) => /<img>.*alt/i.test(message)));
  assert.ok(result.score.communication < 100);
});

test('comments, scripts, and styles do not count as visible content or CSS evidence', () => {
  const html = '<header><!-- <h1>Judul Nyata</h1> --></header><main><script>"Konten nyata dari script"</script><style>.real { display: grid; }</style></main><footer></footer>';
  const css = '/* .real { display: flex; } @media (max-width: 600px) { .real { color: red; } } */';
  const result = validateWebContent(html, css, {
    requireSemantic: true,
    requireFlexbox: true,
    requireGrid: true,
    minMediaQueries: 1,
  });

  assert.equal(result.passed, false);
  assert.equal(result.score.total, 0);
  assert.ok(result.feedback.some((message) => /konten halaman masih kosong/i.test(message)));
  assert.ok(result.feedback.some((message) => /Flexbox/i.test(message)));
  assert.ok(result.feedback.some((message) => /CSS Grid/i.test(message)));
});

test('garbage and invalid nonempty media blocks cannot satisfy responsive requirements', () => {
  const html = '<header><h1>Portal Tim</h1></header><main><p>Informasi operasional diperbarui setiap hari.</p></main><footer><p>Tim komunikasi internal</p></footer>';
  const invalidQueries = [
    '@media garbage { .page { color: red; } }',
    '@media (max-width: nonsense) { .page { color: red; } }',
    '@media (made-up-feature: yes) { .page { color: red; } }',
    '@media (max-width: 600px) garbage { .page { color: red; } }',
    '@media (max-width: 600px) { garbage }',
    '@media { .page { color: red; } }',
  ];
  for (const media of invalidQueries) {
    const result = validateWebContent(html, `.page { display: flex; } ${media}`, {
      requireFlexbox: true,
      minMediaQueries: 1,
    });
    assert.equal(result.passed, false, media);
    assert.ok(result.feedback.some((message) => /@media/.test(message)), media);
    assert.ok(result.score.correctness < 100, media);
  }
});

test('valid legacy and modern media query syntax remains accepted', () => {
  const html = '<header><h1>Portal Tim</h1></header><main><p>Informasi operasional diperbarui setiap hari.</p></main><footer><p>Tim komunikasi internal</p></footer>';
  const css = `
    .page { display: flex; }
    @media only screen and (max-width: 40rem) { .page { flex-direction: column; } }
    @media (400px <= width <= 800px) { .page { gap: 12px; } }
    @media ((hover: hover) or (pointer: coarse)) { .page { padding: 8px; } }
    @media not print and (color) { .page { color: #111; } }
  `;
  const result = validateWebContent(html, css, { requireFlexbox: true, minMediaQueries: 4 });
  assert.equal(result.passed, true);
  assert.equal(result.score.correctness, 100);
});

test('a structured accessible page with real declarations passes', () => {
  const html = `
    <header class="site-header"><h1>Portal Karyawan</h1><nav><a href="#berita">Berita</a></nav></header>
    <main class="content">
      <section class="card-grid"><article><h2>Agenda Hari Ini</h2><p>Rapat koordinasi dimulai pukul sembilan pagi.</p></article></section>
      <img src="tim.png" alt="Tim operasional berkumpul di ruang rapat">
    </main>
    <footer><p>Diterbitkan oleh tim komunikasi internal.</p></footer>
  `;
  const css = `
    .site-header { display : flex; justify-content: space-between; }
    .card-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
    @media (max-width: 600px) { .card-grid { grid-template-columns: 1fr; } }
  `;
  const result = validateWebContent(html, css, {
    requiredTags: ['header', 'main', 'footer', 'nav', 'h1', 'h2', 'img'],
    requiredClasses: ['site-header', 'card-grid'],
    requireSemantic: true,
    requireImgAlt: true,
    requireFlexbox: true,
    requireGrid: true,
    minMediaQueries: 1,
  });

  assert.equal(result.passed, true);
  assert.ok(result.score.total >= 90);
  assert.equal(result.score.correctness, 100);
  assert.ok(result.feedback.some((message) => /siap dideploy/i.test(message)));
});

test('heading skips reduce the score even when every tag exists', () => {
  const html = '<header><h1>Laporan</h1><h3>Ringkasan</h3></header><main><p>Ringkasan operasional bulan ini tersedia.</p></main><footer><p>Tim laporan</p></footer>';
  const result = validateWebContent(html, 'body { color: #111; }', { requireSemantic: true });

  assert.ok(result.score.neatness < 100);
  assert.ok(result.score.communication < 100);
});
