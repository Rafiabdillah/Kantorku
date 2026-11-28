import type { RubricScore, DocumentScale } from '../types';

export interface WordDocStructure {
  rawHtml: string;
  plainText: string;
  wordCount: number;
  paragraphCount: number;
  headings: { level: number; text: string }[];
  hasTable: boolean;
  tableRows: number;
  hasList: boolean;
  hasBold: boolean;
  hasItalic: boolean;
  hasFootnote: boolean;
  hasCoverOrTitle: boolean;
}

const NON_VISIBLE_CONTENT = /<(script|style|noscript|template|head)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi;
const PLACEHOLDER_CONTENT = /\blorem\s+ipsum\b|\b(?:todo|tbd|xxx)\b|\b(?:tulis|isi)\s+di\s+sini\b|\bplaceholder\b|\b(?:belum|akan)\s+diisi\b|\[(?:diisi|lengkapi|isi|tulis|sumber|referensi|nama|tanggal|nomor)(?:\s[^\]]*)?\]/i;
const STOP_WORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'atau', 'ini', 'itu',
  'adalah', 'akan', 'dalam', 'tidak', 'oleh', 'sebagai', 'secara', 'agar', 'supaya',
  'juga', 'sudah', 'belum', 'lebih', 'telah', 'dapat', 'bisa', 'kami', 'kita', 'anda',
  'the', 'and', 'for', 'with', 'from', 'this', 'that', 'are', 'was', 'were', 'into',
]);
const SCALE_WORD_TARGETS: Record<DocumentScale, number> = {
  mikro: 15,
  kecil: 25,
  menengah: 50,
  korporat: 80,
  akademik: 100,
};

interface DocumentAnalysis {
  doc: WordDocStructure;
  words: string[];
  lexicalWords: string[];
  lexicalDiversity: number;
  dominantWordRatio: number;
  sentenceTexts: string[];
  paragraphTexts: string[];
  duplicateParagraphRatio: number;
  duplicateSentenceRatio: number;
  listItemCount: number;
  boldWordCount: number;
  footnoteCount: number;
  tableColumnCounts: number[][];
  hasPlaceholder: boolean;
  placeholderRatio: number;
}

function decodeEntities(text: string): string {
  const namedEntities: Record<string, string> = {
    nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
    ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘',
    rdquo: '”', ldquo: '“', copy: '©', reg: '®', trade: '™',
  };

  return text
    .replace(/&#(x[\da-f]+|\d+);?/gi, (entity, code: string) => {
      const value = code.toLowerCase().startsWith('x') ? parseInt(code.slice(1), 16) : parseInt(code, 10);
      try {
        return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : entity;
      } catch {
        return entity;
      }
    })
    .replace(/&([a-z]+);/gi, (entity, name: string) => namedEntities[name.toLowerCase()] ?? entity);
}

function stripTags(markup: string): string {
  let result = '';
  let cursor = 0;

  while (cursor < markup.length) {
    const start = markup.indexOf('<', cursor);
    if (start === -1) {
      result += markup.slice(cursor);
      break;
    }
    result += markup.slice(cursor, start);
    if (!/[a-z/!?]/i.test(markup[start + 1] ?? '')) {
      result += '<';
      cursor = start + 1;
      continue;
    }

    let quote = '';
    let end = start + 1;
    for (; end < markup.length; end += 1) {
      const char = markup[end];
      if (quote) {
        if (char === quote) quote = '';
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === '>') {
        end += 1;
        break;
      }
    }
    if (end >= markup.length && !markup.slice(start, end).includes('>')) break;
    result += ' ';
    cursor = end;
  }

  return result;
}

function htmlToText(markup: string): string {
  return decodeEntities(stripTags(markup)).replace(/\s+/g, ' ').trim();
}

function tokenize(text: string): string[] {
  return text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+(?:[.’'\-][\p{L}\p{N}]+)*/gu) ?? [];
}

function extractTagBlocks(markup: string, tags: string): string[] {
  const blocks: string[] = [];
  const pattern = new RegExp(String.raw`<(${tags})\b[^>]*>([\s\S]*?)<\/\1\s*>`, 'gi');
  for (const match of markup.matchAll(pattern)) blocks.push(match[2]);
  return blocks;
}

function ratioScore(value: number, target: number): number {
  return Math.max(0, Math.min(100, (value / (target > 0 ? target : 1)) * 100));
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function rounded(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function duplicateRatio(texts: string[]): number {
  const comparable = texts.map((text) => tokenize(text).join(' ')).filter((text) => tokenize(text).length >= 4);
  if (comparable.length < 3) return 0;
  return (comparable.length - new Set(comparable).size) / comparable.length;
}

function analyzeDocument(htmlContent: string): DocumentAnalysis {
  const rawHtml = typeof htmlContent === 'string' ? htmlContent : '';
  const markup = rawHtml.replace(/<!--[\s\S]*?-->/g, ' ').replace(NON_VISIBLE_CONTENT, ' ');
  const plainText = htmlToText(markup);
  const words = tokenize(plainText);
  const lexicalWords = words.filter((word) => word.length > 2 && /\p{L}/u.test(word) && !STOP_WORDS.has(word));
  const uniqueLexicalWords = new Set(lexicalWords);
  const lexicalDiversity = lexicalWords.length ? uniqueLexicalWords.size / lexicalWords.length : 0;
  const frequencies = new Map<string, number>();
  for (const word of lexicalWords) frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
  const dominantWordRatio = lexicalWords.length
    ? Math.max(0, ...frequencies.values()) / lexicalWords.length
    : 0;

  const headings: { level: number; text: string }[] = [];
  const headingPattern = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi;
  for (const match of markup.matchAll(headingPattern)) {
    const text = htmlToText(match[2]);
    if (text) headings.push({ level: Number(match[1]), text });
  }

  const paragraphTexts = extractTagBlocks(markup, 'p').map(htmlToText).filter(Boolean);
  const tableColumnCounts: number[][] = [];
  let tableRows = 0;
  let hasTable = false;
  for (const table of extractTagBlocks(markup, 'table')) {
    const columnCounts: number[] = [];
    let hasDataRow = false;
    for (const row of extractTagBlocks(table, 'tr')) {
      const cells = [...row.matchAll(/<(td|th)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)];
      const nonEmptyCells = cells.filter((cell) => htmlToText(cell[2]));
      if (!nonEmptyCells.length) continue;
      tableRows += 1;
      columnCounts.push(nonEmptyCells.length);
      if (cells.some((cell) => cell[1].toLowerCase() === 'td' && htmlToText(cell[2]))) hasDataRow = true;
    }
    if (columnCounts.length) tableColumnCounts.push(columnCounts);
    hasTable ||= hasDataRow;
  }

  const listBlocks = extractTagBlocks(markup, 'ul|ol');
  const listItems = listBlocks.flatMap((list) => extractTagBlocks(list, 'li')).map(htmlToText).filter(Boolean);
  const hasList = listBlocks.length > 0 && listItems.length > 0;
  const boldWordCount = extractTagBlocks(markup, 'strong|b')
    .reduce((count, text) => count + tokenize(htmlToText(text)).length, 0);
  const hasItalic = extractTagBlocks(markup, 'em|i').some((text) => htmlToText(text));
  const superscripts = extractTagBlocks(markup, 'sup').map(htmlToText).filter(Boolean);
  const bracketCitations = plainText.match(/\[\d+(?:\s*[-,;]\s*\d+)*\]/g) ?? [];
  const footnoteCount = superscripts.length + bracketCitations.length;

  const proseBlocks = extractTagBlocks(markup, 'p|li|blockquote|pre').map(htmlToText).filter(Boolean);
  const sentenceTexts = (proseBlocks.length ? proseBlocks : [plainText])
    .flatMap((text) => text.split(/(?<=[.!?])\s+/u))
    .map((text) => text.trim())
    .filter(Boolean);

  const placeholderMatches = plainText.match(new RegExp(PLACEHOLDER_CONTENT.source, 'gi')) ?? [];
  const placeholderWordCount = placeholderMatches.reduce((count, match) => count + tokenize(match).length, 0);
  const placeholderRatio = words.length ? placeholderWordCount / words.length : 0;

  const doc: WordDocStructure = {
    rawHtml,
    plainText,
    wordCount: words.length,
    paragraphCount: paragraphTexts.length,
    headings,
    hasTable,
    tableRows,
    hasList,
    hasBold: boldWordCount > 0,
    hasItalic,
    hasFootnote: footnoteCount > 0,
    hasCoverOrTitle: headings.some((heading) => heading.level === 1),
  };

  return {
    doc,
    words,
    lexicalWords,
    lexicalDiversity,
    dominantWordRatio,
    sentenceTexts,
    paragraphTexts,
    duplicateParagraphRatio: duplicateRatio(paragraphTexts),
    duplicateSentenceRatio: duplicateRatio(sentenceTexts),
    listItemCount: listItems.length,
    boldWordCount,
    footnoteCount,
    tableColumnCounts,
    hasPlaceholder: placeholderRatio > 0,
    placeholderRatio,
  };
}

export function parseDocumentStructure(htmlContent: string): WordDocStructure {
  return analyzeDocument(htmlContent).doc;
}

export interface WordValidationRequirements {
  scale?: DocumentScale;
  minWords?: number;
  requiredKeywords?: string[];
  requireH1?: boolean;
  requireH2?: boolean;
  requireTable?: boolean;
  minTableRows?: number;
  requireList?: boolean;
  requireBold?: boolean;
  academicPreset?: boolean;
  requireFootnote?: boolean;
}

function headingHierarchyScore(headings: WordDocStructure['headings'], req: WordValidationRequirements): number {
  if (!headings.length) return 0;
  const hasH1 = headings.some((heading) => heading.level === 1);
  const hasH2 = headings.some((heading) => heading.level === 2);
  let skippedLevels = 0;
  for (let index = 1; index < headings.length; index += 1) {
    if (headings[index].level > headings[index - 1].level + 1) skippedLevels += 1;
  }
  const parts = [
    headings[0].level === 1 ? 100 : hasH1 ? 60 : 0,
    Math.max(0, 100 - skippedLevels * 25),
    hasH1 ? 100 : 0,
  ];
  if (req.requireH2 || headings.length > 1) parts.push(hasH2 ? 100 : 0);
  return average(parts);
}

function countPhraseHits(words: string[], phrase: string[]): number[] {
  const hits: number[] = [];
  for (let index = 0; index <= words.length - phrase.length; index += 1) {
    if (phrase.every((word, offset) => words[index + offset] === word)) hits.push(index);
  }
  return hits;
}

export function validateWordDocument(
  htmlContent: string,
  req: WordValidationRequirements
): { passed: boolean; score: RubricScore; feedback: string[] } {
  const analysis = analyzeDocument(htmlContent);
  const { doc } = analysis;
  const feedback: string[] = [];
  const unmet: string[] = [];
  const requirements: WordValidationRequirements = {
    ...req,
    requireH1: req.academicPreset || req.requireH1,
    requireH2: req.academicPreset || req.requireH2,
    requireFootnote: req.academicPreset || req.requireFootnote,
  };

  if (doc.wordCount === 0) {
    const emptyScore: RubricScore = {
      correctness: 0,
      neatness: 0,
      efficiency: 0,
      maintainability: 0,
      communication: 0,
      total: 0,
      feedback: ['Dokumen masih kosong. Tulis naskahnya dulu sebelum mengirim.'],
    };
    return { passed: false, score: emptyScore, feedback: emptyScore.feedback };
  }

  if (req.minWords && doc.wordCount < req.minWords) {
    unmet.push(`Jumlah kata masih kurang (${doc.wordCount}/${req.minWords} kata). Lengkapi uraian dokumen.`);
  }

  const keywordSpecs = (req.requiredKeywords ?? [])
    .map((keyword) => ({ keyword, phrase: tokenize(keyword) }))
    .filter((spec) => spec.phrase.length > 0);
  const keywordHits = keywordSpecs.map((spec) => countPhraseHits(analysis.words, spec.phrase));
  const missingKeywords = keywordSpecs.filter((_, index) => keywordHits[index].length === 0).map((spec) => spec.keyword);
  const keywordCoverage = keywordSpecs.length
    ? (keywordSpecs.length - missingKeywords.length) / keywordSpecs.length
    : 1;
  if (missingKeywords.length) {
    unmet.push(`Kata kunci wajib belum tercakup: "${missingKeywords.join('", "')}".`);
  }

  const markedKeywordTokens = new Set<number>();
  keywordHits.forEach((hits, index) => {
    for (const hit of hits) {
      for (let offset = 0; offset < keywordSpecs[index].phrase.length; offset += 1) markedKeywordTokens.add(hit + offset);
    }
  });
  const keywordDensity = markedKeywordTokens.size / doc.wordCount;
  const isKeywordStuffing = (markedKeywordTokens.size >= 6 && keywordDensity > 0.3)
    || keywordSpecs.some((spec, index) => {
      const occurrences = keywordHits[index].length;
      return occurrences >= 4 && (occurrences * spec.phrase.length) / doc.wordCount > 0.12;
    });

  if (requirements.requireH1 && !doc.hasCoverOrTitle) {
    unmet.push('Gunakan Judul Utama (Heading 1) agar hierarki dokumen rapi.');
  }
  if (requirements.requireH2 && !doc.headings.some((heading) => heading.level === 2)) {
    unmet.push('Gunakan Sub-Judul (Heading 2) untuk membagi bagian dokumen.');
  }
  if (req.requireTable) {
    if (!doc.hasTable) {
      unmet.push('Dokumen wajib memiliki tabel ringkasan data dengan baris yang benar-benar terisi.');
    } else if (req.minTableRows && doc.tableRows < req.minTableRows) {
      unmet.push(`Tabel memerlukan minimal ${req.minTableRows} baris data.`);
    }
  }
  if (req.requireList && !doc.hasList) {
    unmet.push('Gunakan bullet list atau penomoran untuk poin-poin penting.');
  }
  if (req.requireBold && !doc.hasBold) {
    unmet.push('Beri penekanan (Bold) pada kata kunci penting agar mudah dipindai.');
  }
  if (requirements.requireFootnote && !doc.hasFootnote) {
    unmet.push('Sertakan catatan kaki (footnote / sitasi) untuk rujukan dokumen formal.');
  }

  if (req.academicPreset) {
    const subheadings = doc.headings.filter((heading) => heading.level === 2);
    const skippedLevel = doc.headings.some((heading, index) => index > 0 && heading.level > doc.headings[index - 1].level + 1);
    if (subheadings.length < 2) {
      unmet.push('Struktur akademik memerlukan minimal dua sub-bab Heading 2 yang membahas bagian dokumen.');
    }
    if (doc.headings[0]?.level !== 1 || skippedLevel) {
      unmet.push('Struktur akademik harus diawali Heading 1 dan tidak boleh melompati tingkat heading.');
    }
    if (doc.paragraphCount < 2) {
      unmet.push('Struktur akademik memerlukan minimal dua paragraf uraian, bukan hanya judul atau daftar.');
    }
  }

  const lowDiversity = analysis.lexicalWords.length >= 4 && analysis.lexicalDiversity < 0.35;
  const dominantRepetition = analysis.lexicalWords.length >= 5 && analysis.dominantWordRatio > 0.35;
  const duplicateParagraphs = analysis.duplicateParagraphRatio > 0.5;
  const duplicateSentences = analysis.duplicateSentenceRatio > 0.5;
  const isRepetitive = lowDiversity || dominantRepetition || duplicateParagraphs || duplicateSentences;
  const alphabeticWords = analysis.words.filter((word) => /\p{L}/u.test(word)).length;

  if (analysis.placeholderRatio > 0.15) {
    unmet.push('Dokumen masih berisi teks placeholder. Ganti dengan isi yang sesungguhnya.');
  }
  if (isRepetitive) {
    unmet.push('Isi dokumen terlalu repetitif atau kurang beragam. Kembangkan uraian dengan kalimat dan istilah yang bervariasi.');
  }
  if (isKeywordStuffing) {
    unmet.push('Kata kunci terlalu sering diulang. Gunakan secara alami dalam uraian, bukan untuk menambah jumlah kata.');
  }
  if (alphabeticWords < 3) {
    unmet.push('Dokumen belum memuat uraian yang dapat dipahami.');
  }

  const diversityScore = ratioScore(analysis.lexicalDiversity, 0.65);
  const repetitionScore = ratioScore(1 - analysis.dominantWordRatio, 0.8);
  const placeholderScore = ratioScore(1 - analysis.placeholderRatio, 0.85);
  const substanceScore = average([diversityScore, repetitionScore, placeholderScore]);
  const correctnessLengthScore = ratioScore(doc.wordCount, req.minWords ?? 12);
  const correctnessParts = [correctnessLengthScore, substanceScore];
  if (keywordSpecs.length) correctnessParts.push(keywordCoverage * 100);
  const correctness = average(correctnessParts);

  const headingScore = headingHierarchyScore(doc.headings, requirements);
  const neatnessParts = [headingScore];
  if (req.requireTable || doc.hasTable) {
    const consistentTables = analysis.tableColumnCounts.every((rows) => rows[0] >= 2 && rows.every((count) => count === rows[0]));
    neatnessParts.push(doc.hasTable ? (consistentTables ? 100 : 65) : 0);
  }
  if (req.requireList || doc.hasList) neatnessParts.push(ratioScore(analysis.listItemCount, 2));
  if (req.requireBold || doc.hasBold) neatnessParts.push(doc.hasBold ? 100 : 0);
  if (requirements.requireFootnote || doc.hasFootnote) neatnessParts.push(doc.hasFootnote ? 100 : 0);
  const neatness = average(neatnessParts);

  const efficiencyTarget = req.minWords ?? SCALE_WORD_TARGETS[req.scale ?? 'kecil'];
  const efficiency = average([
    ratioScore(doc.wordCount, efficiencyTarget),
    diversityScore,
    repetitionScore,
  ]);

  const sentenceTarget = doc.wordCount < 24 ? 1 : doc.wordCount < 70 ? 2 : 3;
  const paragraphTarget = doc.wordCount < 24 ? 1 : 2;
  const sentenceStructureScore = ratioScore(analysis.sentenceTexts.length, sentenceTarget);
  const paragraphStructureScore = ratioScore(doc.paragraphCount, paragraphTarget);
  const maintainability = average([sentenceStructureScore, paragraphStructureScore, headingScore]);

  const sentenceReadability = average(analysis.sentenceTexts.map((sentence) => {
    const length = tokenize(sentence).length;
    if (length < 4) return ratioScore(length, 4);
    return Math.max(0, 100 - Math.max(0, length - 28) * 3);
  }));
  const developedParagraphs = analysis.paragraphTexts.filter((paragraph) => tokenize(paragraph).length >= 8).length;
  const paragraphDevelopmentScore = doc.paragraphCount ? (developedParagraphs / doc.paragraphCount) * 100 : 0;
  const communicationParts = [sentenceReadability, paragraphDevelopmentScore, headingScore];
  if (keywordSpecs.length) communicationParts.push(keywordCoverage * 100);
  if (requirements.requireFootnote) communicationParts.push(doc.hasFootnote ? 100 : 0);
  const communication = average(communicationParts);

  const score: RubricScore = {
    correctness: rounded(correctness),
    neatness: rounded(neatness),
    efficiency: rounded(efficiency),
    maintainability: rounded(maintainability),
    communication: rounded(communication),
    total: 0,
    feedback,
  };
  score.total = Math.round(
    score.correctness * 0.35 + score.neatness * 0.2 + score.efficiency * 0.15
    + score.maintainability * 0.15 + score.communication * 0.15
  );

  feedback.push(...unmet);
  const passed = unmet.length === 0 && score.total >= 70 && score.correctness >= 60;
  if (passed && feedback.length === 0) {
    feedback.push('Struktur dokumen sangat profesional, rapi, dan memenuhi standar bisnis & akademik Indonesia.');
  }

  return { passed, score, feedback };
}
