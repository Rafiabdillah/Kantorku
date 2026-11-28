import { RubricScore } from '../types';

export interface WebValidationRequirements {
  requiredTags?: string[];
  requiredClasses?: string[];
  requireSemantic?: boolean;
  requireImgAlt?: boolean;
  requireFlexbox?: boolean;
  requireGrid?: boolean;
  minMediaQueries?: number;
  responsiveCheck?: boolean;
}

type HtmlChild = HtmlNode | string;

interface HtmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: HtmlChild[];
}

interface CssDeclaration {
  property: string;
  value: string;
}

interface CssBlock {
  prelude: string;
  declarations: CssDeclaration[];
  children: CssBlock[];
}

interface CssRegion {
  declarations: CssDeclaration[];
  blocks: CssBlock[];
  malformed: boolean;
}

interface TextAssessment {
  valid: boolean;
  reason: 'empty' | 'placeholder' | 'repetitive' | 'gibberish' | null;
}

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const LANDMARKS = ['header', 'main', 'footer'];
const SEMANTIC_TAGS = new Set([...LANDMARKS, 'nav', 'section', 'article', 'aside']);
const PLACEHOLDER_PATTERN = /lorem\s+ipsum|placeholder|your\s+text\s+here|tulis\s+(?:di\s+sini|konten|teks)|isi\s+(?:konten|teks)(?:\s+di\s+sini)?|judul\s+di\s+sini|dummy\s+text|sample\s+text|coming\s+soon|halaman\s+kosong|belum\s+ada\s+konten|\btodo\b|\btbd\b/gi;

const MEDIA_TYPES = new Set(['all', 'screen', 'print', 'speech']);
const MEDIA_NUMBER = '[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[+-]?\\d+)?';
const MEDIA_LENGTH = new RegExp(`^(?:0|${MEDIA_NUMBER}(?:px|em|rem|ex|rex|ch|rch|cap|rcap|ic|ric|lh|rlh|cm|mm|q|in|pc|pt|[sld]?(?:vw|vh|vi|vb|vmin|vmax)))$`, 'i');
const MEDIA_RATIO = new RegExp(`^${MEDIA_NUMBER}\\s*(?:/|:)\\s*${MEDIA_NUMBER}$`, 'i');
const MEDIA_RESOLUTION = new RegExp(`^(?:0|${MEDIA_NUMBER}(?:dpi|dpcm|dppx|x))$`, 'i');
const MEDIA_INTEGER = /^(?:0|[1-9]\d*)$/;
const MEDIA_FEATURE_VALUES: Record<string, RegExp> = {
  orientation: /^(?:portrait|landscape)$/i,
  'color-gamut': /^(?:srgb|p3|rec2020)$/i,
  'video-color-gamut': /^(?:srgb|p3|rec2020)$/i,
  'display-mode': /^(?:fullscreen|standalone|minimal-ui|browser)$/i,
  pointer: /^(?:none|coarse|fine)$/i,
  'any-pointer': /^(?:none|coarse|fine)$/i,
  hover: /^(?:none|hover)$/i,
  'any-hover': /^(?:none|hover)$/i,
  update: /^(?:none|slow|fast)$/i,
  'overflow-block': /^(?:none|scroll|clip|hidden|auto)$/i,
  'overflow-inline': /^(?:none|scroll|clip|hidden|auto)$/i,
  scripting: /^(?:none|initial|enabled)$/i,
  'prefers-color-scheme': /^(?:light|dark)$/i,
  'prefers-reduced-motion': /^(?:no-preference|reduce)$/i,
  'prefers-contrast': /^(?:no-preference|more|less|custom)$/i,
  'forced-colors': /^(?:none|active)$/i,
  'inverted-colors': /^(?:none|inverted)$/i,
  'prefers-reduced-transparency': /^(?:no-preference|reduce)$/i,
  'prefers-reduced-data': /^(?:no-preference|reduce)$/i,
  'nav-controls': /^(?:none|enabled)$/i,
  'device-posture': /^(?:continuous|folded)$/i,
};
const MEDIA_FEATURE_NAMES = new Set([
  ...Object.keys(MEDIA_FEATURE_VALUES),
  'width', 'height', 'device-width', 'device-height', 'aspect-ratio', 'device-aspect-ratio',
  'resolution', 'color', 'color-index', 'monochrome', 'device-pixel-ratio',
]);

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
    copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–',
  };
  return value
    .replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|copy|reg|trade|hellip|mdash|ndash);/gi, (entity, code: string) => {
      if (code.startsWith('#')) {
        const hex = code[1].toLowerCase() === 'x';
        const point = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
        return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : ' ';
      }
      return named[code.toLowerCase()] ?? ' ';
    })
    .replace(/&[a-z][a-z\d]+;/gi, ' ');
}

function sanitizeHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|template|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(script|style|template|head)\b[^>]*\/\s*>/gi, ' ')
    .replace(/<(script|style|template|head)\b[^>]*>[\s\S]*$/gi, ' ');
}

function parseAttributes(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const match of source.matchAll(pattern)) {
    const name = match[1].toLowerCase();
    if (!(name in attrs)) attrs[name] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

function parseHtml(html: string): HtmlNode {
  const root: HtmlNode = { tag: '', attrs: {}, children: [] };
  const stack: HtmlNode[] = [root];
  const tokens = /<(\/?)([a-z][a-z\d:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
  let cursor = 0;

  for (const match of html.matchAll(tokens)) {
    const text = decodeEntities(html.slice(cursor, match.index));
    if (text) stack[stack.length - 1].children.push(text);
    cursor = match.index + match[0].length;
    const closing = match[1] === '/';
    const tag = match[2].toLowerCase();

    if (closing) {
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].tag === tag) {
          stack.length = index;
          break;
        }
      }
      continue;
    }

    const node: HtmlNode = { tag, attrs: parseAttributes(match[3]), children: [] };
    stack[stack.length - 1].children.push(node);
    if (!VOID_TAGS.has(tag) && !/\/\s*$/.test(match[3])) stack.push(node);
  }

  const trailing = decodeEntities(html.slice(cursor));
  if (trailing) stack[stack.length - 1].children.push(trailing);
  return root;
}

function descendants(node: HtmlNode): HtmlNode[] {
  const result: HtmlNode[] = [];
  const visit = (current: HtmlNode): void => {
    for (const child of current.children) {
      if (typeof child === 'string') continue;
      result.push(child);
      visit(child);
    }
  };
  visit(node);
  return result;
}

function textContent(node: HtmlNode): string {
  return node.children.map((child) => {
    if (typeof child === 'string') return child;
    return textContent(child);
  }).join(' ').replace(/\s+/g, ' ').trim();
}

function assessText(text: string): TextAssessment {
  const normalized = text.toLowerCase();
  const tokens = normalized.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (tokens.length === 0) return { valid: false, reason: 'empty' };

  PLACEHOLDER_PATTERN.lastIndex = 0;
  const placeholderMatches = normalized.match(PLACEHOLDER_PATTERN) ?? [];
  if (placeholderMatches.length > 0) {
    const remainder = normalized.replace(PLACEHOLDER_PATTERN, ' ');
    const remainingTokens = remainder.match(/[\p{L}\p{N}]+/gu) ?? [];
    if (remainingTokens.length <= Math.max(1, Math.floor(tokens.length * 0.2))) {
      return { valid: false, reason: 'placeholder' };
    }
  }

  const counts = new Map<string, number>();
  for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
  const mostCommon = Math.max(...counts.values());
  if (tokens.length >= 8 && (counts.size / tokens.length < 0.35 || (mostCommon >= 6 && mostCommon / tokens.length >= 0.75))) {
    return { valid: false, reason: 'repetitive' };
  }

  const gibberish = tokens.filter((token) => {
    if (!/^[a-z]{4,}$/.test(token)) return false;
    if (!/[aeiouy]/.test(token) || /(.)\1{3,}/.test(token)) return true;
    if (/^(?:asdfghjkl|qwertyuiop|zxcvbnm|qazwsx|wsxedc|edcrfv|rfvtgb|tgbyhn|yuhjnm)+$/.test(token)) return true;
    return /^(.{2,6})\1+$/.test(token);
  });
  if (gibberish.length >= 2 || (tokens.length <= 3 && gibberish.length === 1)) {
    return { valid: false, reason: 'gibberish' };
  }

  return { valid: true, reason: null };
}

function stripCssComments(css: string): string {
  let result = '';
  let quote = '';
  for (let index = 0; index < css.length; index += 1) {
    const char = css[index];
    if (quote) {
      result += char;
      if (char === '\\') result += css[index + 1] ?? '';
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      result += char;
    } else if (char === '/' && css[index + 1] === '*') {
      index += 2;
      while (index < css.length && !(css[index] === '*' && css[index + 1] === '/')) index += 1;
      index += 1;
      result += ' ';
    } else {
      result += char;
    }
  }
  return result;
}

function parseDeclaration(source: string): CssDeclaration | null {
  const match = source.match(/^\s*(--[\w-]+|[a-z][\w-]*)\s*:\s*([\s\S]+?)\s*$/i);
  if (!match || !match[2].trim()) return null;
  return { property: match[1].toLowerCase(), value: match[2].trim() };
}

function matchingBrace(source: string, start: number): number {
  let depth = 0;
  let quote = '';
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === '{') depth += 1;
    else if (char === '}' && --depth === 0) return index;
  }
  return -1;
}

function parseCssRegion(source: string): CssRegion {
  const region: CssRegion = { declarations: [], blocks: [], malformed: false };
  let buffer = '';
  let quote = '';
  let parentheses = 0;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      buffer += char;
      if (char === '\\') buffer += source[index + 1] ?? '';
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      buffer += char;
    } else if (char === '(' || char === '[') {
      parentheses += 1;
      buffer += char;
    } else if (char === ')' || char === ']') {
      parentheses = Math.max(0, parentheses - 1);
      buffer += char;
    } else if (char === ';' && parentheses === 0) {
      const declaration = parseDeclaration(buffer);
      if (declaration) region.declarations.push(declaration);
      else if (buffer.trim()) region.malformed = true;
      buffer = '';
    } else if (char === '{' && parentheses === 0) {
      const prelude = buffer.trim();
      buffer = '';
      const end = matchingBrace(source, index);
      if (end < 0) {
        region.malformed = true;
        break;
      }
      const inner = parseCssRegion(source.slice(index + 1, end));
      region.blocks.push({ prelude, declarations: inner.declarations, children: inner.blocks });
      region.malformed ||= inner.malformed;
      index = end;
    } else {
      buffer += char;
    }
  }

  if (buffer.trim() && !parseDeclaration(buffer)) region.malformed = true;
  return region;
}

function flattenBlocks(blocks: CssBlock[]): CssBlock[] {
  return blocks.flatMap((block) => [block, ...flattenBlocks(block.children)]);
}

function readParenthesized(source: string, start = 0): { content: string; end: number } | null {
  if (source[start] !== '(') return null;
  let depth = 0;
  let quote = '';
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === '(') depth += 1;
    else if (char === ')' && --depth === 0) {
      return { content: source.slice(start + 1, index), end: index + 1 };
    }
  }
  return null;
}

function splitTopLevel(source: string, delimiter: string): string[] | null {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') {
      depth -= 1;
      if (depth < 0) return null;
    } else if (char === delimiter && depth === 0) {
      parts.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }
  if (depth !== 0 || quote) return null;
  parts.push(source.slice(start).trim());
  return parts;
}

function mediaFeatureName(name: string): string | null {
  const base = name.toLowerCase().replace(/^-(?:webkit|moz)-/, '').replace(/^(?:min|max)-/, '');
  return MEDIA_FEATURE_NAMES.has(base) ? base : null;
}

function isValidMediaFeatureValue(feature: string, value: string, range = false): boolean {
  const base = mediaFeatureName(feature);
  if (!base) return false;
  if (MEDIA_LENGTH.test(value) && ['width', 'height', 'device-width', 'device-height'].includes(base)) return true;
  if (MEDIA_RATIO.test(value) && ['aspect-ratio', 'device-aspect-ratio'].includes(base)) return true;
  if (MEDIA_RESOLUTION.test(value) && ['resolution', 'device-pixel-ratio'].includes(base)) return true;
  if (!range && MEDIA_INTEGER.test(value) && ['color', 'color-index', 'monochrome'].includes(base)) return true;
  return !range && Boolean(MEDIA_FEATURE_VALUES[base]?.test(value.trim()));
}

function isValidMediaCondition(source: string): boolean {
  let rest = source.trim();
  if (!rest) return false;
  const negation = rest.match(/^not\b\s*/i);
  if (negation) return isValidMediaCondition(rest.slice(negation[0].length));
  const only = rest.match(/^only\b\s*/i);
  if (only) {
    rest = rest.slice(only[0].length);
    const type = rest.match(/^[a-z][a-z0-9-]*/i)?.[0].toLowerCase();
    return !!type && MEDIA_TYPES.has(type) && isValidMediaCondition(rest);
  }

  if (!rest.startsWith('(')) {
    const type = rest.match(/^[a-z][a-z0-9-]*/i)?.[0].toLowerCase();
    if (!type || !MEDIA_TYPES.has(type)) return false;
    rest = rest.slice(type.length).trim();
    if (!rest) return true;
    const typeConnector = rest.match(/^and\b\s*/i);
    if (!typeConnector) return false;
    rest = rest.slice(typeConnector[0].length);
  }

  while (rest) {
    const group = readParenthesized(rest);
    if (!group) return false;
    const feature = group.content.trim();
    const nested = feature.startsWith('(');
    if (nested ? !isValidMediaCondition(feature) : !isValidMediaFeature(feature)) return false;

    rest = rest.slice(group.end).trim();
    if (!rest) return true;
    const connector = rest.match(/^(and|or)\b\s*/i);
    if (!connector) return false;
    rest = rest.slice(connector[0].length).trim();
    // Media types may only occur before the first condition.
    if (!rest.startsWith('(')) return false;
  }
  return false;
}

function isValidMediaFeature(source: string): boolean {
  const feature = source.trim();
  if (MEDIA_FEATURE_NAMES.has(mediaFeatureName(feature) ?? '')) return true;

  const colon = feature.match(/^([a-z][a-z0-9-]*)\s*:\s*([\s\S]+)$/i);
  if (colon) return isValidMediaFeatureValue(colon[1], colon[2].trim());

  const forwardRange = feature.match(/^([a-z][a-z0-9-]*)\s*(<=|>=|<|>)\s*([\s\S]+)$/i);
  if (forwardRange) return isValidMediaFeatureValue(forwardRange[1], forwardRange[3].trim(), true);

  const reverseRange = feature.match(/^([\s\S]+?)\s*(<=|>=|<|>)\s*([a-z][a-z0-9-]*)(?:\s*(<=|>=|<|>)\s*([\s\S]+))?$/i);
  if (reverseRange) {
    const validFeature = ['width', 'height', 'device-width', 'device-height', 'aspect-ratio', 'device-aspect-ratio', 'resolution', 'device-pixel-ratio', 'color', 'color-index', 'monochrome']
      .includes(mediaFeatureName(reverseRange[3]) ?? '');
    return validFeature
      && isValidMediaFeatureValue(reverseRange[3], reverseRange[1].trim(), true)
      && (reverseRange[4] === undefined || isValidMediaFeatureValue(reverseRange[3], reverseRange[5].trim(), true));
  }
  return false;
}

function isValidMediaQuery(prelude: string): boolean {
  const match = prelude.match(/^@media\s+([\s\S]+)$/i);
  if (!match) return false;
  const queries = splitTopLevel(match[1], ',');
  return !!queries?.length && queries.every(isValidMediaCondition);
}

function blockDeclarations(block: CssBlock): CssDeclaration[] {
  return [...block.declarations, ...block.children.flatMap(blockDeclarations)];
}

function ratioScore(signals: number[]): number {
  if (signals.length === 0) return 0;
  return Math.round((signals.reduce((sum, signal) => sum + signal, 0) / signals.length) * 100);
}

function zeroScore(feedback: string[]): RubricScore {
  return { correctness: 0, neatness: 0, efficiency: 0, maintainability: 0, communication: 0, total: 0, feedback };
}

export function validateWebContent(
  html: string,
  css: string,
  req: WebValidationRequirements
): { passed: boolean; score: RubricScore; feedback: string[] } {
  const feedback: string[] = [];
  const unmet: string[] = [];
  const cleanHtml = sanitizeHtml(html);
  const root = parseHtml(cleanHtml);
  const elements = descendants(root);
  const text = textContent(root);
  const content = assessText(text);
  const cleanCss = stripCssComments(css);
  const cssRegion = parseCssRegion(cleanCss);
  const blocks = flattenBlocks(cssRegion.blocks);
  const declarations = blocks.flatMap((block) => block.declarations);
  const hasCssDeclarations = declarations.length > 0;
  const nonEmptyBlocks = blocks.filter((block) => blockDeclarations(block).length > 0).length;
  const cssStructure = blocks.length > 0 ? nonEmptyBlocks / blocks.length : 0;
  const mediaBlocks = blocks.filter((block) => /^@media\b/i.test(block.prelude));
  const validMediaBlocks = mediaBlocks.filter((block) => isValidMediaQuery(block.prelude) && blockDeclarations(block).length > 0);
  const invalidMediaBlocks = mediaBlocks.length - validMediaBlocks.length;
  const minMediaQueries = Math.max(0, req.minMediaQueries ?? (req.responsiveCheck ? 1 : 0));
  const mediaRatio = minMediaQueries > 0 ? Math.min(1, validMediaBlocks.length / minMediaQueries) : 1;
  const hasDisplay = (values: string[]): boolean => declarations.some(({ property, value }) => (
    property === 'display' && values.includes(value.toLowerCase().replace(/\s*!important\s*$/i, ''))
  ));

  const headings = elements.filter((node) => /^h[1-6]$/.test(node.tag));
  const headingTexts = headings.map((node) => textContent(node));
  const h1Count = headings.filter((node) => node.tag === 'h1').length;
  const emptyHeadings = headingTexts.some((heading) => !assessText(heading).valid);
  let skippedHeadingLevel = false;
  for (let index = 1; index < headings.length; index += 1) {
    const previous = Number(headings[index - 1].tag[1]);
    const current = Number(headings[index].tag[1]);
    if (current > previous + 1) skippedHeadingLevel = true;
  }
  const headingQuality = headings.length === 0 ? 0 : ratioScore([
    h1Count === 1 ? 1 : 0,
    emptyHeadings ? 0 : 1,
    skippedHeadingLevel ? 0 : 1,
  ]) / 100;

  const hasMeaningfulContent = (node: HtmlNode): boolean => (
    assessText(textContent(node)).valid
    || descendants(node).some((child) => child.tag === 'img' && assessText(child.attrs.alt ?? '').valid)
  );
  const semanticNodes = elements.filter((node) => SEMANTIC_TAGS.has(node.tag));
  const meaningfulSemanticNodes = semanticNodes.filter(hasMeaningfulContent).length;
  const semanticQuality = semanticNodes.length > 0 ? meaningfulSemanticNodes / semanticNodes.length : 0;
  const landmarksMeaningful = LANDMARKS.every((tag) => {
    const node = elements.find((element) => element.tag === tag);
    return !!node && hasMeaningfulContent(node);
  });

  const images = elements.filter((node) => node.tag === 'img');
  const missingAlt = images.filter((node) => !('alt' in node.attrs));
  const blankAlt = images.filter((node) => 'alt' in node.attrs && !node.attrs.alt.trim());
  const meaningfulAlt = images.filter((node) => 'alt' in node.attrs && assessText(node.attrs.alt).valid).length;
  const altAttributeQuality = images.length > 0 ? (images.length - missingAlt.length) / images.length : 1;
  const altMeaningfulness = images.length > 0 ? meaningfulAlt / images.length : 1;

  const htmlClasses = new Set(elements.flatMap((node) => (node.attrs.class ?? '').toLowerCase().split(/\s+/).filter(Boolean)));
  const cssClasses = new Set(blocks.flatMap((block) => {
    if (block.prelude.startsWith('@')) return [];
    return Array.from(block.prelude.matchAll(/\.(-?[_a-z][\w-]*)/gi), (match) => match[1].toLowerCase());
  }));
  const styledHtmlClasses = [...htmlClasses].filter((name) => cssClasses.has(name)).length;
  const classLinkage = htmlClasses.size > 0 ? styledHtmlClasses / htmlClasses.size : 1;
  const cleanClassAttributes = elements.every((node) => !('class' in node.attrs) || node.attrs.class.trim().length > 0);

  for (const requiredTag of req.requiredTags ?? []) {
    const tag = requiredTag.toLowerCase().replace(/[^a-z\d:-]/g, '');
    if (!elements.some((node) => node.tag === tag)) {
      unmet.push(`Tag wajib <${requiredTag}> belum ditemukan di dalam HTML.`);
    }
  }

  if (missingAlt.length > 0 || (req.requireImgAlt && blankAlt.length > 0)) {
    unmet.push('Tag <img> wajib memiliki atribut "alt" untuk aksesibilitas dan SEO.');
  }

  if (req.requireSemantic && !landmarksMeaningful) {
    unmet.push('Gunakan elemen semantik HTML5 modern (<header>, <main>, <footer>) dengan konten bermakna untuk struktur yang rapi.');
  }

  if (req.requireFlexbox && !hasDisplay(['flex', 'inline-flex'])) {
    unmet.push('Gunakan CSS Flexbox ("display: flex") untuk tata letak elemen.');
  }

  if (req.requireGrid && !hasDisplay(['grid', 'inline-grid'])) {
    unmet.push('Gunakan CSS Grid ("display: grid") untuk menyusun kolom layout.');
  }

  if (validMediaBlocks.length < minMediaQueries) {
    unmet.push(`Wajib menyertakan minimal ${minMediaQueries} breakpoint responsif (@media query) dengan deklarasi CSS.`);
  }
  if (invalidMediaBlocks > 0) {
    unmet.push('Blok @media tidak valid, kosong, atau tanpa deklarasi CSS tidak bisa memenuhi persyaratan responsif.');
  }
  if (cleanCss.trim() && cssRegion.malformed) {
    unmet.push('Struktur CSS belum lengkap. Periksa kurung kurawal dan deklarasi properti CSS.');
  }

  for (const requiredClass of req.requiredClasses ?? []) {
    const name = requiredClass.toLowerCase().trim();
    if (!htmlClasses.has(name) && !cssClasses.has(name)) {
      unmet.push(`Class wajib ".${requiredClass}" belum dipakai di HTML maupun CSS.`);
    }
  }

  if (h1Count === 0) {
    unmet.push('Gunakan satu judul utama <h1> agar struktur heading halaman jelas.');
  } else if (emptyHeadings) {
    unmet.push('Setiap elemen heading perlu diisi teks yang bermakna dan tidak boleh kosong.');
  }

  if (elements.length === 0) {
    const emptyFeedback = ['Panel HTML masih kosong. Bangun struktur halamanmu lebih dulu sebelum mengirim.'];
    return { passed: false, score: zeroScore(emptyFeedback), feedback: emptyFeedback };
  }

  if (!content.valid) {
    const messages = {
      empty: 'Konten halaman masih kosong. Tulis teks nyata di dalam elemen HTML, bukan hanya kerangka atau komentar.',
      placeholder: 'Konten halaman masih berupa placeholder. Ganti teks contoh dengan konten nyata yang relevan.',
      repetitive: 'Konten halaman terlalu repetitif. Sediakan informasi yang bervariasi dan tidak hanya mengulang teks yang sama.',
      gibberish: 'Konten halaman terlihat seperti teks acak (gibberish). Ganti dengan kalimat yang jelas dan bermakna.',
    };
    const contentFeedback = [messages[content.reason ?? 'empty'], ...unmet];
    return { passed: false, score: zeroScore(contentFeedback), feedback: contentFeedback };
  }

  const contentSignal = 1;
  const correctnessSignals = [contentSignal, headingQuality, semanticQuality, altAttributeQuality];
  const neatnessSignals = [contentSignal, headingQuality, semanticQuality, cleanClassAttributes ? 1 : 0, altAttributeQuality];
  const efficiencySignals = [contentSignal, hasCssDeclarations ? 1 : 0, cssStructure, mediaRatio];
  const maintainabilitySignals = [semanticQuality, headingQuality, hasCssDeclarations ? 1 : 0, cssStructure, classLinkage];
  const communicationSignals = [contentSignal, headingQuality, semanticQuality, altMeaningfulness];

  for (const tag of req.requiredTags ?? []) {
    const normalized = tag.toLowerCase().replace(/[^a-z\d:-]/g, '');
    correctnessSignals.push(elements.some((node) => node.tag === normalized) ? 1 : 0);
  }
  for (const name of req.requiredClasses ?? []) {
    const normalized = name.toLowerCase().trim();
    correctnessSignals.push(htmlClasses.has(normalized) || cssClasses.has(normalized) ? 1 : 0);
  }
  if (req.requireSemantic) correctnessSignals.push(landmarksMeaningful ? 1 : 0);
  if (req.requireImgAlt) correctnessSignals.push(missingAlt.length === 0 && blankAlt.length === 0 ? 1 : 0);
  if (req.requireFlexbox) correctnessSignals.push(hasDisplay(['flex', 'inline-flex']) ? 1 : 0);
  if (req.requireGrid) correctnessSignals.push(hasDisplay(['grid', 'inline-grid']) ? 1 : 0);
  if (minMediaQueries > 0) correctnessSignals.push(mediaRatio);
  if (images.length > 0) {
    neatnessSignals.push(altAttributeQuality);
    communicationSignals.push(altMeaningfulness);
  }

  const correctness = ratioScore(correctnessSignals);
  const neatness = ratioScore(neatnessSignals);
  const efficiency = ratioScore(efficiencySignals);
  const maintainability = ratioScore(maintainabilitySignals);
  const communication = ratioScore(communicationSignals);
  const total = Math.round(correctness * 0.35 + neatness * 0.2 + efficiency * 0.15 + maintainability * 0.15 + communication * 0.15);
  const passed = unmet.length === 0 && total >= 70 && correctness >= 60;

  feedback.push(...unmet);
  if (passed && feedback.length === 0) {
    feedback.push('Kode web HTML & CSS sangat bersih, semantik, responsif, dan siap dideploy!');
  }

  return {
    passed,
    score: { correctness, neatness, efficiency, maintainability, communication, total, feedback },
    feedback,
  };
}
