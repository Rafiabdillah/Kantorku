import React, { useState, useEffect, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  List,
  ListOrdered,
  Table as TableIcon,
  FileText,
  Download,
  Bookmark,
  AlignLeft,
  AlignCenter,
  AlignJustify,
} from 'lucide-react';
import { parseDocumentStructure, WordDocStructure } from '../../engine/wordValidator';
import { sound } from '../../services/sound';
import { useSettings } from '../../features/settings/useSettings';

interface WordDocumentEditorProps {
  content: string;
  onChange: (html: string) => void;
  readOnly?: boolean;
}

type WordFont = 'Times New Roman' | 'Arial' | 'Calibri' | 'Georgia';
type WordAlignment = 'left' | 'center' | 'justify';
type WordMargin = 'academic_4333' | 'standard_254' | 'narrow_127';
type WordPaper = 'a4' | 'letter' | 'f4';

export interface WordFormatting {
  fontFamily: WordFont;
  lineSpacing: '1.0' | '1.15' | '1.5' | '2.0';
  marginPreset: WordMargin;
  paperSize: WordPaper;
  watermark: string;
  textAlign: WordAlignment;
}

const WORD_FONTS: WordFont[] = ['Times New Roman', 'Arial', 'Calibri', 'Georgia'];
const WORD_MARGINS: WordMargin[] = ['academic_4333', 'standard_254', 'narrow_127'];
const WORD_PAPERS: WordPaper[] = ['a4', 'letter', 'f4'];
const WORD_ALIGNMENTS: WordAlignment[] = ['left', 'center', 'justify'];

export function extractWordDocument(html: string): { body: string; formatting?: Partial<WordFormatting> } {
  const match = html.match(/^<div\b[^>]*\bclass="[^"]*\bkantorku-word-document\b[^"]*"[^>]*>([\s\S]*)<\/div>$/i);
  if (!match) return { body: html };
  const openingTag = html.slice(0, html.indexOf('>') + 1);
  const attribute = (name: string) => {
    const value = openingTag.match(new RegExp(`\\b${name}="([^"]*)"`, 'i'))?.[1];
    return value?.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  };
  const font = attribute('data-word-font') as WordFont;
  const margin = attribute('data-word-margin') as WordMargin;
  const paper = attribute('data-word-paper') as WordPaper;
  const align = attribute('data-word-align') as WordAlignment;
  const spacing = attribute('data-word-spacing') as WordFormatting['lineSpacing'];
  return {
    body: match[1],
    formatting: {
      ...(WORD_FONTS.includes(font) ? { fontFamily: font } : {}),
      ...(WORD_MARGINS.includes(margin) ? { marginPreset: margin } : {}),
      ...(WORD_PAPERS.includes(paper) ? { paperSize: paper } : {}),
      ...(WORD_ALIGNMENTS.includes(align) ? { textAlign: align } : {}),
      ...(['1.0', '1.15', '1.5', '2.0'].includes(spacing) ? { lineSpacing: spacing } : {}),
      watermark: attribute('data-word-watermark') ?? '',
    },
  };
}

export function buildWordDocument(body: string, formatting: WordFormatting): string {
  const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<div class="kantorku-word-document" data-word-font="${escape(formatting.fontFamily)}" data-word-spacing="${formatting.lineSpacing}" data-word-margin="${formatting.marginPreset}" data-word-paper="${formatting.paperSize}" data-word-align="${formatting.textAlign}" data-word-watermark="${escape(formatting.watermark)}" style="font-family:${escape(formatting.fontFamily)};line-height:${formatting.lineSpacing};text-align:${formatting.textAlign}">${body}</div>`;
}

export function buildWordExportDocument(content: string, formatting: WordFormatting): string {
  const { body } = extractWordDocument(content);
  const pageSize = formatting.paperSize === 'letter' ? '21.59cm 27.94cm'
    : formatting.paperSize === 'f4' ? '21.5cm 33cm' : '21cm 29.7cm';
  const margin = formatting.marginPreset === 'academic_4333' ? '4cm 3cm 3cm 3cm'
    : formatting.marginPreset === 'standard_254' ? '2.54cm' : '1.27cm';
  const watermark = formatting.watermark
    ? `<p style="text-align:center;color:#d1d5db;font-size:48pt;font-weight:bold">${formatting.watermark.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`
    : '';
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>Dokumen PT Maju Sejahtera</title><style>@page{size:${pageSize};margin:${margin}}body{font-family:'${formatting.fontFamily}';line-height:${formatting.lineSpacing};text-align:${formatting.textAlign}}</style></head><body>${watermark}${body}</body></html>`;
}

export const WordDocumentEditor: React.FC<WordDocumentEditorProps> = ({
  content,
  onChange,
  readOnly = false,
}) => {
  const { settings } = useSettings();
  const initialDocument = extractWordDocument(content);
  const configuredFont = {
    times_new_roman: 'Times New Roman', arial: 'Arial', calibri: 'Calibri', georgia: 'Georgia',
  }[String(settings.word_default_font)] as WordFont | undefined;
  const configuredMargin = {
    academic_4333: 'academic_4333', standard_254: 'standard_254', narrow_127: 'narrow_127',
  }[String(settings.word_margin_preset)] as WordMargin | undefined;
  const configuredPaper = ['a4', 'letter', 'f4'].includes(String(settings.word_paper_size))
    ? settings.word_paper_size as WordPaper : 'a4';
  const [formatting, setFormatting] = useState<WordFormatting>({
    fontFamily: 'Times New Roman',
    lineSpacing: '1.5',
    marginPreset: 'academic_4333',
    paperSize: 'a4',
    watermark: '',
    textAlign: 'left',
    ...initialDocument.formatting,
    ...(!initialDocument.formatting ? {
      fontFamily: configuredFont ?? 'Times New Roman',
      marginPreset: configuredMargin ?? 'academic_4333',
      paperSize: configuredPaper,
    } : {}),
  });
  const formattingRef = useRef(formatting);
  formattingRef.current = formatting;
  const lastEmittedBodyRef = useRef(initialDocument.body);
  const [docMeta, setDocMeta] = useState<WordDocStructure | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
        underline: {},
      }),
      Table.configure({
        resizable: true,
      }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: initialDocument.body,
    editable: !readOnly,
    editorProps: {
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Isi dokumen Word' },
    },
    onUpdate: ({ editor }) => {
      sound.playTyping();
      const body = editor.getHTML();
      lastEmittedBodyRef.current = body;
      onChange(buildWordDocument(body, formattingRef.current));
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const external = extractWordDocument(content);
    if (external.formatting) {
      setFormatting((current) => ({ ...current, ...external.formatting }));
    }
    if (external.body !== editor.getHTML() && external.body !== lastEmittedBodyRef.current) {
      lastEmittedBodyRef.current = external.body;
      editor.commands.setContent(external.body, { emitUpdate: false });
    }
  }, [content, editor]);

  useEffect(() => {
    editor?.setEditable(!readOnly, false);
  }, [editor, readOnly]);

  const updateFormatting = (patch: Partial<WordFormatting>) => {
    if (readOnly || !editor) return;
    const next = { ...formattingRef.current, ...patch };
    formattingRef.current = next;
    setFormatting(next);
    onChange(buildWordDocument(editor.getHTML(), next));
  };

  // Structure analysis scans the entire document; debounce it so every keystroke does
  // not block the editor's render. The latest committed content always wins.
  useEffect(() => {
    const timer = window.setTimeout(() => setDocMeta(parseDocumentStructure(content)), 200);
    return () => window.clearTimeout(timer);
  }, [content]);

  const handleExportDoc = () => {
    sound.playClick();
    const sourceHTML = buildWordExportDocument(content, formatting);
    const source = 'data:application/vnd.ms-word;charset=utf-8,' + encodeURIComponent(sourceHTML);
    const fileDownload = document.createElement('a');
    document.body.appendChild(fileDownload);
    fileDownload.href = source;
    fileDownload.download = 'dokumen_pt_maju_sejahtera.doc';
    fileDownload.click();
    document.body.removeChild(fileDownload);
  };

  const insertSampleTable = () => {
    sound.playClick();
    if (!editor) return;
    editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  };

  const insertFootnote = () => {
    sound.playClick();
    if (!editor) return;
    editor.chain().focus().insertContent('<sup>[1]</sup> ').run();
  };

  return (
      <div className="flex flex-col h-full bg-slate-100 rounded-2xl border border-slate-200 shadow-sm overflow-hidden select-none">
      {settings.word_show_formatting_symbols && (
        <style>{'.kantorku-word-page p::after{content:" ¶";color:#94a3b8}.kantorku-word-page br::after{content:" ↵";color:#94a3b8}'}</style>
      )}
      {/* Word Ribbon Toolbar */}
      <div className="relative shrink-0">
      <div
        className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 p-2 px-3 pb-2.5 bg-white border-b border-slate-200 text-xs overflow-x-auto touch-pan-x"
        aria-label="Toolbar format dokumen, geser ke samping untuk melihat semua alat"
      >
        {/* Style Dropdown / Heading Buttons */}
        <div className="flex items-center gap-1 border-r border-slate-200 pr-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              editor?.chain().focus().toggleHeading({ level: 1 }).run();
            }}
            disabled={readOnly}
            aria-label="Judul Heading 1"
            className={`px-2 min-h-[44px] min-w-[44px] rounded-lg font-bold flex items-center justify-center cursor-pointer touch-manipulation transition ${
              editor?.isActive('heading', { level: 1 })
                ? 'bg-blue-100 text-blue-700'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Heading 1 (Judul Utama)"
          >
            H1
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              editor?.chain().focus().toggleHeading({ level: 2 }).run();
            }}
            disabled={readOnly}
            aria-label="Judul Heading 2"
            className={`px-2 min-h-[44px] min-w-[44px] rounded-lg font-bold flex items-center justify-center cursor-pointer touch-manipulation transition ${
              editor?.isActive('heading', { level: 2 })
                ? 'bg-blue-100 text-blue-700'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Heading 2 (Sub-Judul)"
          >
            H2
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              editor?.chain().focus().setParagraph().run();
            }}
            disabled={readOnly}
            aria-label="Paragraf normal"
            className={`px-2 min-h-[44px] min-w-[44px] rounded-lg text-xs font-semibold flex items-center justify-center cursor-pointer touch-manipulation transition ${
              editor?.isActive('paragraph') && !editor?.isActive('heading')
                ? 'bg-blue-100 text-blue-700'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Normal Paragraf"
          >
            P
          </button>
        </div>

        {/* Font Family Selector */}
        <div className="flex items-center gap-1 border-r border-slate-200 pr-2 shrink-0">
          <select
            value={formatting.fontFamily}
            aria-label="Jenis huruf"
            disabled={readOnly}
            onChange={(e) => updateFormatting({ fontFamily: e.target.value as WordFont })}
            className="text-xs min-h-[44px] bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-700 font-medium outline-none cursor-pointer"
          >
            <option value="Times New Roman">Times New Roman (Akademik)</option>
            <option value="Georgia">Georgia (Elegan)</option>
            <option value="Calibri">Calibri (Bisnis)</option>
            <option value="Arial">Arial (Modern)</option>
          </select>
        </div>

        {/* Text Formats & Line Spacing */}
        <div className="flex items-center gap-1 border-r border-slate-200 pr-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              editor?.chain().focus().toggleBold().run();
            }}
            disabled={readOnly}
            className={`p-1.5 min-h-[44px] min-w-[44px] rounded-lg font-bold flex items-center justify-center cursor-pointer touch-manipulation transition ${
              editor?.isActive('bold')
                ? 'bg-blue-100 text-blue-700'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Tebal (Bold Ctrl+B)"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              editor?.chain().focus().toggleItalic().run();
            }}
            disabled={readOnly}
            className={`p-1.5 min-h-[44px] min-w-[44px] rounded-lg italic flex items-center justify-center cursor-pointer touch-manipulation transition ${
              editor?.isActive('italic')
                ? 'bg-blue-100 text-blue-700'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Miring (Italic Ctrl+I)"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              editor?.chain().focus().toggleUnderline().run();
            }}
            disabled={readOnly}
            className={`p-1.5 min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center cursor-pointer touch-manipulation transition ${
              editor?.isActive('underline')
                ? 'bg-blue-100 text-blue-700'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Garis Bawah (Underline Ctrl+U)"
          >
            <UnderlineIcon className="w-4 h-4" />
          </button>
          <select
            value={formatting.lineSpacing}
            disabled={readOnly}
            onChange={(e) => updateFormatting({ lineSpacing: e.target.value as WordFormatting['lineSpacing'] })}
            className="text-[11px] min-h-[44px] bg-slate-50 border border-slate-200 rounded px-1.5 py-1 text-slate-700 font-medium cursor-pointer"
            title="Spasi Baris"
            aria-label="Spasi baris"
          >
            <option value="1.0">1.0</option>
            <option value="1.15">1.15</option>
            <option value="1.5">1.5 (Skripsi/Makalah)</option>
            <option value="2.0">2.0</option>
          </select>
        </div>

        {/* Alignment & Lists */}
        <div className="flex items-center gap-1 border-r border-slate-200 pr-2 shrink-0">
          <button
            type="button"
            onClick={() => updateFormatting({ textAlign: 'left' })}
            disabled={readOnly}
            className={`p-1.5 min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center cursor-pointer touch-manipulation transition ${
              formatting.textAlign === 'left' ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Rata Kiri"
            aria-label="Rata kiri"
          >
            <AlignLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => updateFormatting({ textAlign: 'center' })}
            disabled={readOnly}
            className={`p-1.5 min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center cursor-pointer touch-manipulation transition ${
              formatting.textAlign === 'center' ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Rata Tengah"
            aria-label="Rata tengah"
          >
            <AlignCenter className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => updateFormatting({ textAlign: 'justify' })}
            disabled={readOnly}
            className={`p-1.5 min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center cursor-pointer touch-manipulation transition ${
              formatting.textAlign === 'justify' ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Rata Kanan Kiri (Justify)"
            aria-label="Rata kanan kiri"
          >
            <AlignJustify className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              editor?.chain().focus().toggleBulletList().run();
            }}
            disabled={readOnly}
            className={`p-1.5 min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center cursor-pointer touch-manipulation transition ${
              editor?.isActive('bulletList')
                ? 'bg-blue-100 text-blue-700'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Bullet List"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              editor?.chain().focus().toggleOrderedList().run();
            }}
            disabled={readOnly}
            className={`p-1.5 min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center cursor-pointer touch-manipulation transition ${
              editor?.isActive('orderedList')
                ? 'bg-blue-100 text-blue-700'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Numbered List"
          >
            <ListOrdered className="w-4 h-4" />
          </button>
        </div>

        {/* Margin Preset & Table */}
        <div className="flex items-center gap-1.5 border-r border-slate-200 pr-2 shrink-0">
          <select
            value={formatting.marginPreset}
            disabled={readOnly}
            onChange={(e) => updateFormatting({ marginPreset: e.target.value as WordMargin })}
            className="text-[11px] min-h-[44px] bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-700 font-medium cursor-pointer"
            title="Preset Margin Kertas"
            aria-label="Preset margin kertas"
          >
            <option value="academic_4333">Margin 4-3-3-3 cm (Akademik ID)</option>
            <option value="standard_254">Margin 2.54 cm (Normal Bisnis)</option>
            <option value="narrow_127">Margin 1.27 cm (Hemat Kertas)</option>
          </select>

          <button
            type="button"
            onClick={insertSampleTable}
            disabled={readOnly}
            className="p-1.5 px-2 min-h-[44px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium flex items-center gap-1 text-xs cursor-pointer touch-manipulation transition active:scale-95"
            title="Sisipkan Tabel Matriks Tindak Lanjut"
          >
            <TableIcon className="w-3.5 h-3.5 text-blue-600" />
            <span>Tabel</span>
          </button>
          <button
            type="button"
            onClick={insertFootnote}
            disabled={readOnly}
            className="p-1.5 px-2 min-h-[44px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium flex items-center gap-1 text-xs cursor-pointer touch-manipulation transition active:scale-95"
            title="Sisipkan Catatan Kaki / Sitasi [1]"
          >
            <Bookmark className="w-3.5 h-3.5 text-purple-600" />
            <span>Sitasi</span>
          </button>
        </div>

        {/* Paper, Watermark & Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={formatting.paperSize}
            disabled={readOnly}
            onChange={(e) => updateFormatting({ paperSize: e.target.value as WordPaper })}
            className="text-[11px] min-h-[44px] bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-700 font-medium cursor-pointer"
            aria-label="Ukuran kertas"
          >
            <option value="a4">Kertas A4</option>
            <option value="letter">Kertas Letter</option>
            <option value="f4">Kertas F4 / Folio</option>
          </select>
          <select
            value={formatting.watermark}
            disabled={readOnly}
            onChange={(e) => updateFormatting({ watermark: e.target.value })}
            className="text-[11px] min-h-[44px] bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-700 font-medium cursor-pointer"
            title="Watermark Dokumen"
            aria-label="Watermark dokumen"
          >
            <option value="">Tanpa Watermark</option>
            <option value="DRAFT">Watermark DRAFT</option>
            <option value="RAHASIA">Watermark RAHASIA</option>
            <option value="PT MAJU SEJAHTERA">Watermark PT Maju Sejahtera</option>
          </select>

          <button
            type="button"
            onClick={handleExportDoc}
            className="flex items-center gap-1 px-2.5 py-1 min-h-[44px] bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-lg transition active:scale-95 cursor-pointer touch-manipulation"
            title="Ekspor ke file Word (.doc)"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor DOC</span>
          </button>
        </div>
      </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent sm:hidden"
        />
      </div>

      {/* Document Workspace (A4 Paper Layout) */}
      <div className="flex-1 overflow-auto p-3 sm:p-6 md:p-8 flex justify-center bg-slate-200/80 relative">
        <div
          className={`kantorku-word-page w-full bg-white rounded-lg shadow-xl border border-slate-300 relative text-slate-900 outline-none focus-within:ring-2 focus-within:ring-blue-500/50 prose prose-slate text-sm transition-all ${
            formatting.marginPreset === 'academic_4333'
              ? 'p-6 sm:pl-16 sm:pr-12 sm:pt-16 sm:pb-12'
              : formatting.marginPreset === 'standard_254'
                ? 'p-6 sm:p-10 md:p-12'
                : 'p-4 sm:p-6'
          }`}
          style={{
            fontFamily: formatting.fontFamily,
            lineHeight: Number(formatting.lineSpacing),
            textAlign: formatting.textAlign,
            maxWidth: formatting.paperSize === 'a4' ? '210mm' : formatting.paperSize === 'letter' ? '216mm' : '215mm',
            minHeight: formatting.paperSize === 'a4' ? '297mm' : formatting.paperSize === 'letter' ? '279mm' : '330mm',
          }}
        >
          {/* Watermark Diagonal Overlay */}
          {formatting.watermark && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-10 overflow-hidden">
              <span className="text-slate-200 text-4xl sm:text-5xl md:text-6xl font-black uppercase tracking-widest -rotate-45 opacity-60">
                {formatting.watermark}
              </span>
            </div>
          )}

          {/* TipTap Editable Document Surface */}
          <div className="tiptap-doc-wrapper outline-none min-h-[500px]">
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {/* Word Document Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-slate-50 border-t border-slate-200 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-semibold text-slate-700">{docMeta?.wordCount ?? 0} Kata</span>
          </div>
          <span>•</span>
          <span>{docMeta?.paragraphCount ?? 0} Paragraf</span>
          <span>•</span>
          <span>{docMeta?.headings.length ?? 0} Judul (H1/H2)</span>
          {docMeta?.hasTable && (
            <>
              <span>•</span>
              <span className="text-emerald-700 font-semibold">
                Tabel ({docMeta.tableRows} Baris)
              </span>
            </>
          )}
          {docMeta?.hasFootnote && (
            <>
              <span>•</span>
              <span className="text-purple-700 font-semibold">Sitasi / Footnote</span>
            </>
          )}
        </div>
        <div className="text-[11px] text-slate-500 font-medium">
          Format: Kertas {formatting.paperSize.toUpperCase()} • {formatting.marginPreset === 'academic_4333' ? 'Margin Akademik 4-3-3-3 cm' : formatting.marginPreset === 'standard_254' ? 'Margin Normal 2.54 cm' : 'Margin Sempit 1.27 cm'} • Spasi {formatting.lineSpacing}
        </div>
      </div>
    </div>
  );
};
