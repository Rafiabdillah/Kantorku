import React, { useState, useEffect, useRef } from 'react';
import { Play, CheckCircle2, XCircle, Terminal, AlertTriangle, Code2 } from 'lucide-react';
import { basicSetup } from 'codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import { runCodeWithTests, extractFunctionName, TestCase, CodeExecutionResult } from '../../engine/codeSandbox';
import { sound } from '../../services/sound';
import { useSettings } from '../../features/settings/useSettings';

interface CodeScriptEditorProps {
  code: string;
  onChange: (newCode: string) => void;
  testCases?: TestCase[];
  onTestCompletion?: (passed: boolean) => void;
  readOnly?: boolean;
  ungraded?: boolean;
}

export const CodeScriptEditor: React.FC<CodeScriptEditorProps> = ({
  code,
  onChange,
  testCases = [],
  onTestCompletion,
  readOnly = false,
  ungraded = false,
}) => {
  const { settings } = useSettings();
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [result, setResult] = useState<CodeExecutionResult | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const editableCompartment = useRef(new Compartment()).current;
  const runningRef = useRef(false);
  const mountedRef = useRef(true);
  const runGenerationRef = useRef(0);
  const codeRef = useRef(code);
  const lastEmittedCodeRef = useRef(code);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onTestCompletionRef = useRef(onTestCompletion);
  onTestCompletionRef.current = onTestCompletion;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runGenerationRef.current += 1;
    };
  }, []);

  // Initialize CodeMirror 6 editor
  useEffect(() => {
    if (!containerRef.current) return;

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        sound.playTyping();
        const newCode = update.state.doc.toString();
        codeRef.current = newCode;
        lastEmittedCodeRef.current = newCode;
        setResult(null);
        onChangeRef.current(newCode);
      }
    });

    const tabSize = Number(settings.code_tab_size) === 4 ? 4 : 2;
    const fontFamily = {
      jetbrains_mono: '"JetBrains Mono", ui-monospace, monospace',
      fira_code: '"Fira Code", ui-monospace, monospace',
      consolas: 'Consolas, ui-monospace, monospace',
      source_code_pro: '"Source Code Pro", ui-monospace, monospace',
    }[String(settings.code_font_family)] || 'ui-monospace, monospace';
    const theme = String(settings.code_theme || 'one_dark');
    const lightTheme = theme === 'github_light';

    const state = EditorState.create({
      doc: code,
      extensions: [
        basicSetup,
        EditorView.contentAttributes.of({ 'aria-label': 'Editor kode JavaScript' }),
        javascript(),
        ...(lightTheme ? [] : [oneDark]),
        editableCompartment.of(EditorView.editable.of(!(readOnly || runningRef.current))),
        EditorView.lineWrapping,
        EditorState.tabSize.of(tabSize),
        keymap.of([indentWithTab, ...defaultKeymap]),
        updateListener,
        EditorView.theme({
          '&': {
            height: '100%',
            fontSize: '13px',
            fontFamily,
            color: lightTheme ? '#1e293b' : theme === 'dracula' ? '#f8f8f2' : '#e2e8f0',
            backgroundColor: lightTheme ? '#ffffff' : theme === 'dracula' ? '#282a36' : '#090d16',
          },
          '.cm-scroller': {
            overflow: 'auto',
            fontFamily: 'inherit',
          },
          '.cm-gutters': {
            backgroundColor: '#090d16',
            color: '#94a3b8',
            borderRight: '1px solid #1e293b',
          },
          '.cm-content': {
            padding: '12px 8px',
          },
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });

    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [settings.code_tab_size, settings.code_font_family, settings.code_theme]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: editableCompartment.reconfigure(EditorView.editable.of(!(readOnly || isRunning))),
    });
  }, [readOnly, isRunning, editableCompartment]);

  // Update external changes if CodeMirror doc differs
  useEffect(() => {
    const view = viewRef.current;
    if (code === lastEmittedCodeRef.current) return;
    codeRef.current = code;
    lastEmittedCodeRef.current = code;
    runGenerationRef.current += 1;
    setResult(null);
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    if (currentDoc !== code) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: code },
      });
    }
  }, [code]);

  const handleRun = async () => {
    if (runningRef.current || readOnly) return;
    runningRef.current = true;
    const generation = ++runGenerationRef.current;
    setIsRunning(true);
    setResult(null);
    sound.playClick();

    const currentCode = codeRef.current;
    const fnName = extractFunctionName(currentCode);

    let res: CodeExecutionResult;
    try {
      res = await runCodeWithTests(currentCode, testCases, fnName, {
        allowUngraded: ungraded,
        timeoutMs: Number(settings.code_timeout_seconds) * 1000,
      });
    } finally {
      runningRef.current = false;
      if (mountedRef.current) setIsRunning(false);
    }
    if (!mountedRef.current || generation !== runGenerationRef.current) return;
    if (settings.code_error_translation === false) res.friendlyError = undefined;
    setResult(res);

    if (ungraded) {
      if (res.success) sound.playSuccess();
      else sound.playError();
      return;
    }
    if (res.success) {
      sound.playSuccess();
      onTestCompletionRef.current?.(true);
    } else {
      sound.playError();
      onTestCompletionRef.current?.(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-900 rounded-2xl border border-slate-800 shadow-xl overflow-hidden font-mono text-xs text-slate-100">
      {/* Editor Header */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-slate-950 border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Code2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-semibold text-slate-300 truncate">script.js</span>
          <span className="text-[11px] bg-slate-800 px-2 py-0.5 rounded text-slate-400 font-sans hidden sm:inline shrink-0">
            CodeMirror 6 • Web Worker Sandbox
          </span>
        </div>
        <button
          type="button"
          onClick={handleRun}
          disabled={isRunning || readOnly}
          aria-busy={isRunning}
          className="flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-sans font-semibold text-xs shadow-md transition active:scale-95 disabled:opacity-50 cursor-pointer touch-manipulation shrink-0"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{isRunning ? 'Mengeksekusi...' : ungraded ? 'Jalankan' : 'Jalankan & Tes'}</span>
        </button>
      </div>

      {/* CodeMirror 6 Editor Container */}
      <div className="flex-1 overflow-hidden bg-[#090d16] min-h-[180px] relative" ref={containerRef} />

      {/* Test Case & Console Panel */}
      <div className="border-t border-slate-800 bg-slate-950 p-3 max-h-56 overflow-y-auto">
        {result && (
          <div className="space-y-3">
            {/* Friendly Error Diagnostic */}
            {result.friendlyError && (
              <div className="p-2.5 bg-rose-950/80 border border-rose-700/60 rounded-xl flex items-start gap-2.5 text-rose-200">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold font-sans text-rose-300 text-xs">Petunjuk Perbaikan:</div>
                  <div className="text-[11px] mt-0.5 font-sans leading-relaxed">{result.friendlyError}</div>
                </div>
              </div>
            )}

            {/* Test Cases Results */}
            {result.testResults.length > 0 && (
              <div>
                <div className="text-[11px] text-slate-400 font-semibold mb-1.5 uppercase tracking-wide">
                  Hasil Uji Coba ({result.testResults.filter((t) => t.passed).length}/{result.testResults.length} Lolos):
                </div>
                <div className="space-y-1.5">
                  {result.testResults.map((tc, idx) => (
                    <div
                      key={idx}
                      className={`p-2 rounded-lg border text-[11px] flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between ${
                        tc.passed
                          ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                          : 'bg-rose-950/40 border-rose-800/60 text-rose-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {tc.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        )}
                        <span className="min-w-0">{tc.description}</span>
                        {tc.hidden && <span className="text-[11px] bg-slate-800 px-1 rounded text-slate-400 shrink-0">Hidden</span>}
                      </div>
                      {!tc.passed && !tc.hidden && (
                        <div className="text-[11px] text-slate-400 font-mono break-all sm:text-right">
                          Harapan: {JSON.stringify(tc.expected)} | Hasil: {JSON.stringify(tc.actual)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Console Output */}
            {result.output.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-semibold mb-1">
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Output Console:</span>
                </div>
                <div className="bg-black/60 p-2 rounded-lg font-mono text-[11px] text-slate-300 space-y-0.5 border border-slate-800">
                  {result.output.map((out, i) => (
                    <div key={i}>{out}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!result && (
          <div className="text-slate-500 text-[11px] italic flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5" />
            <span>Klik "Jalankan & Tes" untuk mengevaluasi kode terhadap test cases.</span>
          </div>
        )}
      </div>
    </div>
  );
};
