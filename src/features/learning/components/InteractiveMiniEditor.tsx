/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * KantorKu v2.0 - Interactive Mini Editor for Lesson Steps
 * Supports Excel mini-grid, Web HTML/CSS preview, and JavaScript sandbox.
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ExcelFormulaEngine, formatCellValue } from '../../../engine/formula';
import { runCodeWithTests, type TestCase } from '../../../engine/codeSandbox';
import { Play, RotateCcw, CheckCircle2, HelpCircle, StepForward } from 'lucide-react';
import { WalkthroughStep } from '../types';

const LESSON_PREVIEW_CSP = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'";
const WORD_PREVIEW_CSP = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'";

export function buildLessonPreviewDocument(body: string, title: string, kind: 'web' | 'word', css = ''): string {
  const csp = kind === 'web' ? LESSON_PREVIEW_CSP : WORD_PREVIEW_CSP;
  return `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="UTF-8">
    <meta http-equiv="Content-Security-Policy" content="${csp}">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title}</title>
    <style>* { box-sizing: border-box; } body { margin: 0; padding: 12px; font-family: system-ui, sans-serif; } ${css}</style>
  </head>
  <body>${body}</body>
</html>`;
}

interface InteractiveMiniEditorProps {
  editorType: 'excel' | 'word' | 'coding' | 'web';
  initialData: Record<string, any>;
  expectedResult?: any;
  expectedFormula?: string;
  expectedCodeFragment?: string;
  expectedFunctionName?: string;
  codeTestCases?: TestCase[];
  targetCell?: string;
  walkthrough?: WalkthroughStep[];
  instruction?: string;
  onValidate?: (passed: boolean) => void;
  onEvaluatingChange?: (evaluating: boolean) => void;
  readOnly?: boolean;
}

function scanLessonCode(source: string): { commentFree: string; literals: Array<{ start: number; end: number }> } {
  let commentFree = '';
  const literals: Array<{ start: number; end: number }> = [];

  for (let index = 0; index < source.length;) {
    if (source.startsWith('//', index) || source.startsWith('/*', index)) {
      const block = source[index + 1] === '*';
      const endMarker = block ? '*/' : '\n';
      let end = source.indexOf(endMarker, index + 2);
      if (end < 0) end = source.length;
      else if (!block) end += 1;
      const skipped = source.slice(index, end);
      commentFree += skipped.replace(/[^\n]/g, ' ');
      index = end;
      continue;
    }

    const quote = source[index];
    if (quote === '"' || quote === "'" || quote === '`') {
      const start = index;
      index += 1;
      while (index < source.length) {
        if (source[index] === '\\') index += 2;
        else if (source[index++] === quote) break;
      }
      const literal = source.slice(start, Math.min(index, source.length));
      commentFree += literal;
      literals.push({ start, end: Math.min(index, source.length) });
      continue;
    }

    if (source[index] === '/') {
      const before = source.slice(0, index).trimEnd();
      const canStartRegex = !before || /[({[=,:;!?&|+\-*%^~<>]$/.test(before)
        || /\b(return|throw|case|delete|void|typeof|instanceof|in|of|yield|await)$/.test(before);
      if (canStartRegex) {
        const start = index;
        index += 1;
        let inClass = false;
        let closed = false;
        while (index < source.length) {
          const char = source[index];
          if (char === '\\') index += 2;
          else {
            if (char === '[') inClass = true;
            else if (char === ']') inClass = false;
            else if (char === '/' && !inClass) {
              index += 1;
              while (index < source.length && /[A-Za-z]/.test(source[index])) index += 1;
              closed = true;
              break;
            }
            index += 1;
          }
        }
        if (closed) {
          const literal = source.slice(start, index);
          commentFree += literal;
          literals.push({ start, end: index });
          continue;
        }
        index = start;
      }
    }

    commentFree += source[index];
    index += 1;
  }

  return { commentFree, literals };
}

function normalizeWithMap(value: string): { text: string; indices: number[] } {
  let text = '';
  const indices: number[] = [];
  for (let index = 0; index < value.length; index++) {
    if (!/\s/.test(value[index])) {
      text += value[index];
      indices.push(index);
    }
  }
  return { text, indices };
}

export function matchesLessonCodeFragment(code: string, fragment: string): boolean {
  const normalizedFragment = normalizeWithMap(fragment).text;
  if (!normalizedFragment) return false;
  const scanned = scanLessonCode(code);
  const normalizedCode = normalizeWithMap(scanned.commentFree);
  let from = 0;
  while (from <= normalizedCode.text.length - normalizedFragment.length) {
    const match = normalizedCode.text.indexOf(normalizedFragment, from);
    if (match < 0) return false;
    const start = normalizedCode.indices[match];
    const insideLiteral = scanned.literals.some((literal) => start >= literal.start && start < literal.end);
    if (!insideLiteral) return true;
    from = match + 1;
  }
  return false;
}

export function resolveLessonTargetCell(instruction: string, explicitCell?: string): string {
  if (explicitCell) return explicitCell.toUpperCase();
  return instruction.match(/\bsel\s+([A-Z]{1,2}[1-9]\d*)\b/i)?.[1]?.toUpperCase() ?? '';
}

function normalizeFormula(value: string): string {
  let normalized = '';
  let quoted = false;
  for (let index = 0; index < value.length; index++) {
    const char = value[index];
    if (char === '"') {
      quoted = !quoted;
      normalized += char;
    } else if (quoted || !/\s/.test(char)) {
      normalized += quoted ? char : char.toLowerCase();
    }
  }
  return normalized;
}

export function validateLessonExcelCell(options: {
  address: string;
  value: string;
  targetCell: string;
  grid: Record<string, { raw: string }>;
  expectedFormula?: string;
  expectedResult?: unknown;
}): boolean {
  const { address, value, targetCell, grid, expectedFormula, expectedResult } = options;
  if (!targetCell || address.toUpperCase() !== targetCell.toUpperCase()) return false;
  if (expectedFormula !== undefined && normalizeFormula(value) !== normalizeFormula(expectedFormula)) return false;
  if (expectedResult === undefined) return expectedFormula !== undefined;
  const engine = new ExcelFormulaEngine(grid as any);
  const evaluated = value.startsWith('=') ? engine.evaluateFormula(value.substring(1)).value : value;
  return String(evaluated) === String(expectedResult)
    || value.toLowerCase().replace(/\s+/g, '') === String(expectedResult).toLowerCase().replace(/\s+/g, '');
}

function normalizePreviewText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function stripPreviewComments(value: string): string {
  return value.replace(/<!--[\s\S]*?-->/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ');
}

function htmlText(value: string): string {
  return normalizePreviewText(value.replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
}

function htmlAttributes(value: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  const pattern = /([\w:-]+)\s*=\s*(["'])(.*?)\2/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(value))) attributes[match[1].toLowerCase()] = match[3];
  return attributes;
}

function matchesHtmlTarget(html: string, target: string): boolean {
  if (typeof DOMParser !== 'undefined') {
    const document = new DOMParser().parseFromString(html, 'text/html');
    document.querySelectorAll('script, style, template, noscript').forEach((element) => element.remove());
    if (target.trim().startsWith('<')) {
      const expectedDocument = new DOMParser().parseFromString(`<body>${target}</body>`, 'text/html');
      const expectedElements = Array.from(expectedDocument.body.children);
      if (expectedElements.length === 0) return false;
      const matchesElement = (actual: Element, expected: Element): boolean => {
        if (actual.tagName !== expected.tagName) return false;
        for (const attribute of Array.from(expected.attributes)) {
          if (actual.getAttribute(attribute.name) !== attribute.value) return false;
        }
        const expectedChildren = Array.from(expected.children);
        if (expectedChildren.length > 0 && !expectedChildren.every((child) => (
          Array.from(actual.querySelectorAll(child.tagName.toLowerCase())).some((candidate) => matchesElement(candidate, child))
        ))) return false;
        const expectedText = normalizePreviewText(expected.textContent ?? '');
        return !expectedText || normalizePreviewText(actual.textContent ?? '') === expectedText;
      };
      return expectedElements.every((expected) => (
        Array.from(document.body.querySelectorAll(expected.tagName.toLowerCase())).some((actual) => matchesElement(actual, expected))
      ));
    }
    const attribute = target.match(/^([\w:-]+)\s*=\s*(["'])(.*?)\2$/);
    if (attribute) {
      return Array.from(document.body.querySelectorAll('*')).some((element) => (
        element.getAttribute(attribute[1]) === attribute[3]
      ));
    }
    return normalizePreviewText(document.body.textContent ?? '').includes(normalizePreviewText(target));
  }

  const executable = stripPreviewComments(html).replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1>/gi, ' ');
  const tag = target.match(/^<\/?([A-Za-z][\w-]*)\b/)?.[1];
  if (target.startsWith('<') && tag) {
    const escapedTag = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const targetOpening = target.match(new RegExp(`^<${escapedTag}\\b([^>]*)>`, 'i'));
    const expectedAttributes = htmlAttributes(targetOpening?.[1] ?? '');
    const expectedText = htmlText(target.replace(/^<[^>]*>/, '').replace(/<\/[^>]+>$/, ''));
    const closingTag = new RegExp(`</${escapedTag}\\s*>`, 'i');
    const elements = closingTag.test(target)
      ? Array.from(executable.matchAll(new RegExp(`<${escapedTag}\\b([^>]*)>([\\s\\S]*?)</${escapedTag}\\s*>`, 'gi')))
      : Array.from(executable.matchAll(new RegExp(`<${escapedTag}\\b([^>]*)>`, 'gi')));
    return elements.some((element) => {
      const actualAttributes = htmlAttributes(element[1] ?? '');
      if (!Object.entries(expectedAttributes).every(([name, value]) => actualAttributes[name] === value)) return false;
      return !expectedText || htmlText(element[2] ?? '') === expectedText;
    });
  }
  const attribute = target.match(/^([\w:-]+)\s*=\s*(["'])(.*?)\2$/);
  if (attribute) return new RegExp(`\\b${attribute[1]}\\s*=\\s*(["'])${attribute[3]}\\1`, 'i').test(executable);
  return htmlText(executable).includes(normalizePreviewText(target));
}

function matchesCssTarget(css: string, target: string): boolean {
  if (typeof CSSStyleSheet !== 'undefined') {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      const rules = Array.from(sheet.cssRules).map((rule) => rule.cssText).join('\n');
      return normalizePreviewText(rules).toLowerCase().includes(normalizePreviewText(target).toLowerCase());
    } catch {
      return false;
    }
  }
  return normalizePreviewText(stripPreviewComments(css)).toLowerCase().includes(normalizePreviewText(target).toLowerCase());
}

export function matchesLessonPreviewTarget(html: string, css: string, target: string, kind: 'web' | 'word'): boolean {
  const expected = String(target);
  const cssTarget = kind === 'web' && (/^[\w-]+\s*:/.test(expected) || expected.startsWith('@'));
  return cssTarget ? matchesCssTarget(css, expected) : matchesHtmlTarget(html, expected);
}

export const InteractiveMiniEditor: React.FC<InteractiveMiniEditorProps> = ({
  editorType,
  initialData,
  expectedResult,
  expectedFormula,
  expectedCodeFragment,
  expectedFunctionName,
  codeTestCases,
  targetCell = '',
  walkthrough = [],
  instruction,
  onValidate,
  onEvaluatingChange,
  readOnly = false,
}) => {
  // --- EXCEL STATE ---
  const [grid, setGrid] = useState<Record<string, { raw: string; format?: string }>>(() => {
    if (editorType === 'excel' && initialData) {
      return JSON.parse(JSON.stringify(initialData));
    }
    return {};
  });
  const [activeCell, setActiveCell] = useState<string>('B2');
  const [miniDisplayValues, setMiniDisplayValues] = useState<Record<string, string>>({});
  const formulaEngine = useMemo(() => new ExcelFormulaEngine(grid as any), [grid]);

  // --- WEB STATE ---
  const [htmlContent, setHtmlContent] = useState<string>(initialData.html || '');
  const [cssContent, setCssContent] = useState<string>(initialData.css || '');

  // --- CODING STATE ---
  const [codeContent, setCodeContent] = useState<string>(initialData.code || '');
  const [codeOutput, setCodeOutput] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const runningRef = useRef(false);
  const editorReadOnly = readOnly || isRunning;

  // --- WORD STATE ---
  const [wordContent, setWordContent] = useState<string>(initialData.word || '');

  // --- COACH MARK / WALKTHROUGH STATE ---
  const [walkthroughIndex, setWalkthroughIndex] = useState<number>(-1);
  const [evaluationFeedback, setEvaluationFeedback] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  useEffect(() => {
    if (walkthroughIndex >= 0 && walkthroughIndex < walkthrough.length) {
      const step = walkthrough[walkthroughIndex];
      if (step.targetCell) {
        setActiveCell(step.targetCell);
      }
    }
  }, [walkthroughIndex, walkthrough]);

  // Compute lesson cell results after commit, sharing dependencies across the mini-grid.
  // The instant check in handleExcelCellChange remains the learning validation event.
  useEffect(() => {
    if (editorType !== 'excel') return;
    const values: Record<string, string> = {};
    formulaEngine.withDisplayCache(() => {
      for (const row of ['1', '2', '3', '4', '5', '6']) {
        for (const col of ['A', 'B', 'C']) {
          const address = `${col}${row}`;
          const item = grid[address];
          const raw = item?.raw || '';
          const result = raw.startsWith('=')
            ? formulaEngine.evaluateFormula(raw.substring(1))
            : { value: raw };
          values[address] = formatCellValue(result.value, item?.format as any);
        }
      }
    });
    setMiniDisplayValues(values);
  }, [editorType, formulaEngine, grid]);

  // Handle Coach Mark Stepper
  const handleNextWalkthrough = () => {
    if (walkthroughIndex + 1 < walkthrough.length) {
      setWalkthroughIndex(walkthroughIndex + 1);
    } else {
      setWalkthroughIndex(-1);
    }
  };

  const handleStartWalkthrough = () => {
    setWalkthroughIndex(0);
  };

  // Run Code Execution
  const handleRunCode = async () => {
    if (runningRef.current || editorReadOnly) return;
    runningRef.current = true;
    setIsRunning(true);
    onEvaluatingChange?.(true);
    onValidate?.(false);
    setCodeOutput(null);
    try {
      const graded = expectedCodeFragment !== undefined || codeTestCases !== undefined;
      const res = graded
        ? await runCodeWithTests(codeContent, codeTestCases ?? [], expectedFunctionName)
        : await runCodeWithTests(codeContent, [], undefined, { allowUngraded: true });
      const outputText = res.output.join('\n') || (res.success ? 'Kode berjalan tanpa error.' : res.friendlyError || res.error || '');
      setCodeOutput(outputText);

      const fragmentPassed = expectedCodeFragment === undefined
        || matchesLessonCodeFragment(codeContent, expectedCodeFragment);
      const outputPassed = expectedResult === undefined
        || outputText.split(/\r?\n/).some((line) => line.trim() === String(expectedResult).trim());
      const passed = res.success && fragmentPassed && outputPassed;
      setIsSuccess(passed);
      setEvaluationFeedback(passed
        ? 'Benar! Kode berjalan dan hasil sesuai target pelajaran.'
        : 'Kode belum berhasil atau hasil belum sesuai target. Periksa output dan coba lagi.');
      onValidate?.(passed);
    } catch (err: any) {
      setCodeOutput(`Error: ${err.message}`);
      setIsSuccess(false);
      setEvaluationFeedback('Kode gagal dijalankan. Periksa sintaks dan coba lagi.');
      onValidate?.(false);
    } finally {
      runningRef.current = false;
      setIsRunning(false);
      onEvaluatingChange?.(false);
    }
  };

  const invalidateValidation = () => {
    if (isSuccess) onValidate?.(false);
    setIsSuccess(false);
    setEvaluationFeedback(null);
  };

  // Reset Editor
  const handleReset = () => {
    if (editorReadOnly) return;
    if (editorType === 'excel') setGrid(JSON.parse(JSON.stringify(initialData)));
    if (editorType === 'web') {
      setHtmlContent(initialData.html || '');
      setCssContent(initialData.css || '');
    }
    if (editorType === 'coding') {
      setCodeContent(initialData.code || '');
      setCodeOutput(null);
    }
    if (editorType === 'word') setWordContent(initialData.word || '');
    setIsSuccess(false);
    setEvaluationFeedback(null);
    setWalkthroughIndex(-1);
    onValidate?.(false);
  };

  const handleExcelCellChange = (address: string, val: string) => {
    if (editorReadOnly) return;
    invalidateValidation();
    const nextGrid = { ...grid, [address]: { ...grid[address], raw: val } };
    setGrid(nextGrid);

    if (expectedResult !== undefined || expectedFormula !== undefined) {
      const passed = validateLessonExcelCell({
        address,
        value: val,
        targetCell,
        grid: nextGrid,
        expectedFormula,
        expectedResult,
      });
      if (passed) {
        setIsSuccess(true);
        setEvaluationFeedback('Kerja bagus! Rumus dan nilaimu tepat.');
      } else {
        setIsSuccess(false);
        setEvaluationFeedback(`Hasil sel ${targetCell || address} belum sesuai target. Coba rumus atau nilai lainnya.`);
      }
      onValidate?.(passed);
    }
  };

  const handleValidatePreview = () => {
    const passed = expectedResult !== undefined && matchesLessonPreviewTarget(
      htmlContent,
      cssContent,
      String(expectedResult),
      editorType === 'word' ? 'word' : 'web',
    );
    setIsSuccess(passed);
    setEvaluationFeedback(passed ? 'Benar! Perubahan yang diminta sudah ditemukan.' : 'Perubahan yang diminta belum ditemukan. Cocokkan dengan instruksi lalu coba lagi.');
    onValidate?.(passed);
  };

  const activeWalkthroughStep = walkthroughIndex >= 0 ? walkthrough[walkthroughIndex] : null;

  return (
    <div className="flex flex-col gap-3 p-4 bg-slate-900 text-slate-100 rounded-2xl border border-slate-800 shadow-md">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase tracking-wide">
            Mini-Editor {editorType.toUpperCase()}
          </span>
          {instruction && <span className="text-xs text-slate-300 font-medium">{instruction}</span>}
        </div>

        <div className="flex items-center gap-2">
          {walkthrough.length > 0 && (
            <button
              type="button"
              onClick={handleStartWalkthrough}
              className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-500 text-white flex items-center gap-1.5 transition cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Lihat Caranya ({walkthrough.length} Langkah)</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleReset}
            disabled={editorReadOnly}
            title="Reset editor"
            aria-label="Reset editor"
            className="inline-flex min-h-11 min-w-11 items-center justify-center p-1 hover:bg-slate-800 text-slate-500 hover:text-slate-200 rounded-lg transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active Coach Mark Walkthrough Banner */}
      {activeWalkthroughStep && (
        <div className="p-3 bg-teal-950/80 border border-teal-500/40 rounded-xl flex items-center justify-between gap-3 text-xs text-teal-200 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-teal-500 text-slate-950 font-bold flex items-center justify-center text-[11px] shrink-0">
              {walkthroughIndex + 1}
            </span>
            <span>{activeWalkthroughStep.instruction}</span>
          </div>
          <button
            type="button"
            onClick={handleNextWalkthrough}
            className="px-2 py-1 rounded bg-teal-500 text-slate-950 font-bold hover:bg-teal-400 transition cursor-pointer shrink-0 flex items-center gap-1"
          >
            <span>{walkthroughIndex + 1 === walkthrough.length ? 'Paham!' : 'Lanjut'}</span>
            <StepForward className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* 1. EXCEL EDITOR */}
      {editorType === 'excel' && (
        <div className="overflow-x-auto bg-slate-950 p-2 rounded-xl border border-slate-800 font-mono text-xs">
          <div className="flex items-center gap-2 mb-2 px-1 text-[11px] text-slate-500">
            <span className="font-bold text-emerald-400">{activeCell}</span>
            <input
              type="text"
              value={grid[activeCell]?.raw || ''}
              onChange={(e) => handleExcelCellChange(activeCell, e.target.value)}
              readOnly={editorReadOnly}
              placeholder="Ketik rumus atau angka..."
              className="flex-1 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
            />
          </div>

          <table className="border-collapse w-full text-slate-200">
            <thead>
              <tr className="bg-slate-900 text-slate-500 text-[11px]">
                <th className="p-1 border border-slate-800 w-8">#</th>
                <th className="p-1 border border-slate-800 min-w-[80px]">A</th>
                <th className="p-1 border border-slate-800 min-w-[100px]">B</th>
                <th className="p-1 border border-slate-800 min-w-[100px]">C</th>
              </tr>
            </thead>
            <tbody>
              {['1', '2', '3', '4', '5', '6'].map((row) => (
                <tr key={row}>
                  <td className="p-1 border border-slate-800 text-center bg-slate-900 text-slate-500 text-[11px]">
                    {row}
                  </td>
                  {['A', 'B', 'C'].map((col) => {
                    const addr = `${col}${row}`;
                    const isSelected = activeCell === addr;
                    const val = miniDisplayValues[addr] ?? '';
                    const isTargetWalkthrough = activeWalkthroughStep?.targetCell === addr;

                    return (
                      <td
                        key={addr}
                        role="button"
                        tabIndex={0}
                        aria-label={`Pilih sel ${addr}`}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            setActiveCell(addr);
                          }
                        }}
                        onClick={() => setActiveCell(addr)}
                        className={`p-1.5 border border-slate-800 cursor-pointer transition select-none ${
                          isSelected ? 'bg-emerald-950/60 ring-1 ring-emerald-500' : 'hover:bg-slate-900'
                        } ${isTargetWalkthrough ? 'animate-pulse bg-teal-900/40 border-teal-400' : ''}`}
                      >
                        <div className="truncate">{val || <span className="text-slate-700">-</span>}</div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 2. CODING / JAVASCRIPT EDITOR */}
      {editorType === 'coding' && (
        <div className="flex flex-col gap-2">
          <textarea
            value={codeContent}
            readOnly={editorReadOnly}
            onChange={(e) => {
              invalidateValidation();
              setCodeContent(e.target.value);
              setCodeOutput(null);
            }}
            rows={5}
            className="w-full bg-slate-950 p-3 rounded-xl border border-slate-800 font-mono text-xs text-emerald-300 focus:outline-none focus:border-emerald-500 resize-none"
          />
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handleRunCode}
              disabled={editorReadOnly}
              aria-busy={isRunning}
              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{isRunning ? 'Menjalankan...' : 'Jalankan Kode'}</span>
            </button>
            {codeOutput !== null && (
              <span className="text-xs text-slate-500 font-mono">Hasil Output Terminal:</span>
            )}
          </div>
          {codeOutput !== null && (
            <pre className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 font-mono text-xs text-slate-300 overflow-x-auto">
              {codeOutput}
            </pre>
          )}
        </div>
      )}

      {/* 3. WEB (HTML & CSS LIVE PREVIEW) */}
      {editorType === 'web' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <span className="text-[11px] text-slate-500 font-mono uppercase">Kode HTML & CSS:</span>
            <textarea
              value={htmlContent}
              readOnly={editorReadOnly}
              onChange={(e) => {
                invalidateValidation();
                setHtmlContent(e.target.value);
              }}
              rows={5}
              className="w-full bg-slate-950 p-2.5 rounded-xl border border-slate-800 font-mono text-xs text-amber-300 resize-none"
              placeholder="HTML markup..."
            />
            {initialData.css && (
              <textarea
                value={cssContent}
                readOnly={editorReadOnly}
                onChange={(e) => {
                  invalidateValidation();
                  setCssContent(e.target.value);
                }}
                rows={3}
                className="w-full bg-slate-950 p-2.5 rounded-xl border border-slate-800 font-mono text-xs text-blue-300 resize-none"
                placeholder="CSS styles..."
              />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-[11px] text-slate-500 font-mono uppercase">Pratinjau Browser:</span>
            <iframe
              title="Pratinjau browser pelajaran Web"
              sandbox=""
              srcDoc={buildLessonPreviewDocument(htmlContent, 'Pratinjau Web Pelajaran', 'web', cssContent)}
              className="flex-1 w-full min-h-[140px] bg-white text-slate-900 rounded-xl border border-slate-700 text-xs"
            />
          </div>
        </div>
      )}

      {/* 4. WORD VIEWER / EDITOR */}
      {editorType === 'word' && (
        <div className="flex flex-col gap-2">
          <textarea
            value={wordContent}
            readOnly={editorReadOnly}
            onChange={(e) => {
              invalidateValidation();
              setWordContent(e.target.value);
            }}
            rows={4}
            className="w-full bg-slate-950 p-2.5 rounded-xl border border-slate-800 font-mono text-xs text-slate-200 resize-none"
            placeholder="Ketik tag HTML format Word..."
          />
          <iframe
            title="Pratinjau dokumen pelajaran Word"
            sandbox=""
            srcDoc={buildLessonPreviewDocument(wordContent, 'Pratinjau Word Pelajaran', 'word')}
            className="w-full min-h-[100px] bg-white text-slate-900 rounded-xl border border-slate-700 text-xs"
          />
        </div>
      )}

      {/* Feedback banner */}
      {(editorType === 'web' || editorType === 'word') && expectedResult !== undefined && (
        <button type="button" onClick={handleValidatePreview} className="self-start min-h-11 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold">
          Periksa Hasil
        </button>
      )}
      {evaluationFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
            isSuccess ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40' : 'bg-rose-950/80 text-rose-300 border border-rose-500/40'
          }`}
        >
          {isSuccess && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          <span>{evaluationFeedback}</span>
        </div>
      )}
    </div>
  );
};
