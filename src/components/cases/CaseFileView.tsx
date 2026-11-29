import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { CASE_FILES } from '../../content/caseFiles';
import { CaseCatalogView } from './CaseCatalogView';
import { WordDocumentEditor } from '../editor/WordDocumentEditor';
import { CharacterAvatar } from '../character/CharacterAvatar';
import { SpreadsheetEditor } from '../editor/SpreadsheetEditor';
import { WebPreviewEditor } from '../editor/WebPreviewEditor';
import { CodeScriptEditor } from '../editor/CodeScriptEditor';
import { CaseFile, CaseWorkState, CellData, ModuleType } from '../../types';
import { CHARACTERS } from '../../data/characters';
import { CharacterSpeechControls } from '../character/CharacterSpeechControls';
import { sound } from '../../services/sound';
import confetti from 'canvas-confetti';
import {
  Mail,
  MessageSquare,
  Clock,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Award,
  ArrowLeft,
  Volume2,
  FileText,
  Send,
  BookOpen,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { ModalDialog } from '../common/ModalDialog';
import { TaskBrief } from '../common/TaskBrief';
import {
  CaseEvaluation,
  RUBRIC_DIMENSIONS,
  RUBRIC_LABELS,
  UNMEASURED_RUBRIC,
} from '../../engine/evaluation';
import {
  getCaseScopeChanges,
  getReachedScopeChanges,
  getUnacceptedReachedScopeChanges,
} from '../../engine/caseSubmission';

export {
  evaluateCaseSubmission,
  getCaseScopeChanges,
  getReachedScopeChanges,
  getUnacceptedReachedScopeChanges,
} from '../../engine/caseSubmission';

const CASE_WORK_DEBOUNCE_MS = 300;
const SCOPE_CHANGE_HOUR_MS = 60 * 60 * 1000;

type EditableCaseWork = Pick<
  CaseWorkState,
  'sheet' | 'code' | 'word' | 'html' | 'css' | 'clarificationAnswers' | 'handoverNote' | 'acceptedScopeChanges'
>;

type CaseWorkPersist = (patch: Partial<CaseWorkState>) => void;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cloneInitialSheet(sheet: CaseFile['initialData']['excel']): NonNullable<CaseFile['initialData']['excel']> {
  return sheet ? JSON.parse(JSON.stringify(sheet)) as typeof sheet : {};
}

/** Keep valid saved edits, but make drafts from older saves safe to reopen. */
export function hydrateCaseWork(
  caseItem: CaseFile,
  persistedWork: Partial<CaseWorkState>,
  now = Date.now(),
): CaseWorkState {
  const startedAt = Number.isFinite(persistedWork.startedAt) ? persistedWork.startedAt! : now;
  const clarificationAnswers = isRecord(persistedWork.clarificationAnswers)
    ? Object.fromEntries(
      Object.entries(persistedWork.clarificationAnswers).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    )
    : {};
  const acceptedScopeChanges = Array.isArray(persistedWork.acceptedScopeChanges)
    ? Array.from(new Set(
      persistedWork.acceptedScopeChanges.filter(
        (description): description is string => typeof description === 'string',
      ),
    ))
    : [];

  return {
    sheet: isRecord(persistedWork.sheet)
      ? persistedWork.sheet as CaseWorkState['sheet']
      : cloneInitialSheet(caseItem.initialData.excel),
    code: typeof persistedWork.code === 'string' ? persistedWork.code : caseItem.initialData.code || '',
    word: typeof persistedWork.word === 'string' ? persistedWork.word : caseItem.initialData.word || '',
    html: typeof persistedWork.html === 'string' ? persistedWork.html : caseItem.initialData.html || '',
    css: typeof persistedWork.css === 'string' ? persistedWork.css : caseItem.initialData.css || '',
    clarificationAnswers,
    handoverNote: typeof persistedWork.handoverNote === 'string' ? persistedWork.handoverNote : '',
    startedAt,
    deadlineAt: Number.isFinite(persistedWork.deadlineAt)
      ? persistedWork.deadlineAt!
      : startedAt + caseItem.deadlineHours * SCOPE_CHANGE_HOUR_MS,
    acceptedScopeChanges,
    completedAt: Number.isFinite(persistedWork.completedAt) ? persistedWork.completedAt : undefined,
  };
}

function editableWorkFrom(work: CaseWorkState): EditableCaseWork {
  return {
    sheet: work.sheet,
    code: work.code,
    word: work.word,
    html: work.html,
    css: work.css,
    clarificationAnswers: work.clarificationAnswers,
    handoverNote: work.handoverNote,
    acceptedScopeChanges: work.acceptedScopeChanges,
  };
}

/** Coalesces rapid editor updates and exposes an explicit flush for navigation/reload. */
export function createCaseDraftController(
  initialWork: EditableCaseWork,
  persist: CaseWorkPersist,
  debounceMs = CASE_WORK_DEBOUNCE_MS,
) {
  let snapshot = initialWork;
  let pendingPatch: Partial<CaseWorkState> = {};
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const clearDebounce = () => {
    if (debounceTimer !== null) clearTimeout(debounceTimer);
    debounceTimer = null;
  };

  const flush = () => {
    clearDebounce();
    if (Object.keys(pendingPatch).length === 0) return;
    const patch = pendingPatch;
    pendingPatch = {};
    persist(patch);
  };

  return {
    getSnapshot: () => snapshot,
    update(patch: Partial<EditableCaseWork>, persistImmediately = false): EditableCaseWork {
      snapshot = { ...snapshot, ...patch };
      if (persistImmediately) {
        flush();
        persist(patch);
      } else {
        pendingPatch = { ...pendingPatch, ...patch };
        clearDebounce();
        debounceTimer = setTimeout(flush, debounceMs);
      }
      return snapshot;
    },
    flush,
    dispose: flush,
  };
}

function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const clock = [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
  return days > 0 ? `${days} hari ${clock}` : clock;
}

function formatScopeChangeTime(hour: number): string {
  return hour >= 1 ? `Jam ke-${hour}` : `Menit ke-${Math.round(hour * 60)}`;
}

export function formatCaseDeadline(deadlineAt: number, now: number): { label: string; overdue: boolean } {
  if (!Number.isFinite(deadlineAt)) return { label: 'Tenggat tidak tersedia', overdue: false };
  const remaining = deadlineAt - now;
  return remaining > 0
    ? { label: `Sisa ${formatDuration(remaining)}`, overdue: false }
    : { label: `Terlambat ${formatDuration(-remaining)}`, overdue: true };
}

export const CaseFileView: React.FC = () => {
  const activeCaseId = useGameStore((s) => s.activeCaseId);
  const activeCaseWork = useGameStore((s) => activeCaseId ? s.caseWorkByCaseId[activeCaseId] : undefined);
  const caseItem = CASE_FILES.find((c) => c.id === activeCaseId);
  if (!caseItem || !activeCaseWork) return <CaseCatalogView />;
  return <CaseWorkspace key={`${caseItem.id}:${activeCaseWork.startedAt}`} caseItem={caseItem} initialWork={activeCaseWork} />;
};

const CaseWorkspace: React.FC<{ caseItem: CaseFile; initialWork: CaseWorkState }> = ({ caseItem, initialWork }) => {
  const closeCaseFile = useGameStore((s) => s.closeCaseFile);
  const activeProfileId = useGameStore((s) => s.activeProfileId);
  const addErrorLog = useGameStore((s) => s.addErrorLog);
  const updateCaseWork = useGameStore((s) => s.updateCaseWork);
  const completeCaseWork = useGameStore((s) => s.completeCaseWork);

  const [work] = useState(() => hydrateCaseWork(caseItem, initialWork));
  const workContext = { profileId: activeProfileId, startedAt: work.startedAt };
  const controllerRef = useRef<ReturnType<typeof createCaseDraftController> | null>(null);
  if (controllerRef.current === null) {
    controllerRef.current = createCaseDraftController(
      editableWorkFrom(work),
      (patch) => updateCaseWork(caseItem.id, patch, workContext),
    );
  }
  const draftController = controllerRef.current;
  const [draft, setDraft] = useState<EditableCaseWork>(() => draftController.getSnapshot());
  const mountedRef = useRef(true);
  const submissionInFlightRef = useRef(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [showCompleteModal, setShowCompleteModal] = useState<boolean>(false);
  const [caseReview, setCaseReview] = useState<CaseEvaluation | null>(null);
  const [activeMobileTab, setActiveMobileTab] = useState<'brief' | 'editor' | 'handover'>('editor');
  const [editorExpanded, setEditorExpanded] = useState<boolean>(false);
  const requiredEditorModules = caseItem.deliverables?.length
    ? Array.from(new Set(caseItem.deliverables.map((deliverable) => deliverable.module)))
    : [caseItem.module];
  const [activeEditorModule, setActiveEditorModule] = useState<ModuleType>(() => (
    requiredEditorModules.includes(caseItem.module)
      ? caseItem.module
      : requiredEditorModules[0]
  ));
  const workspaceRef = useRef<HTMLDivElement>(null);

  const {
    sheet: sheetData,
    word: wordData,
    html: htmlData,
    css: cssData,
    code: codeData,
    clarificationAnswers,
    handoverNote,
    acceptedScopeChanges,
  } = draft;

  const flushPendingCaseWork = useCallback(() => draftController.flush(), [draftController]);
  const commitActiveEditor = useCallback(() => {
    const activeElement = document.activeElement;
    if (
      activeElement instanceof HTMLElement &&
      !(activeElement instanceof HTMLButtonElement) &&
      workspaceRef.current?.contains(activeElement)
    ) {
      activeElement.blur();
    }
  }, []);

  const updateDraft = useCallback((patch: Partial<EditableCaseWork>, persistImmediately = false) => {
    setDraft(draftController.update(patch, persistImmediately));
  }, [draftController]);

  // Normalize legacy drafts once so fallback timestamps and missing fields survive the next reopen.
  useEffect(() => {
    updateCaseWork(caseItem.id, work, workContext);
  }, [activeProfileId, caseItem.id, updateCaseWork, work]);

  useLayoutEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // Blur before host nodes disappear so a spreadsheet cell edit commits on navigation.
      commitActiveEditor();
      draftController.dispose();
    };
  }, [commitActiveEditor, draftController]);

  useEffect(() => {
    const flushOnPageHide = () => {
      commitActiveEditor();
      draftController.flush();
    };
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') flushOnPageHide();
    };
    window.addEventListener('pagehide', flushOnPageHide);
    window.addEventListener('beforeunload', flushOnPageHide);
    document.addEventListener('visibilitychange', flushWhenHidden);
    return () => {
      window.removeEventListener('pagehide', flushOnPageHide);
      window.removeEventListener('beforeunload', flushOnPageHide);
      document.removeEventListener('visibilitychange', flushWhenHidden);
    };
  }, [commitActiveEditor, draftController]);

  useEffect(() => {
    const updateClock = () => setNow(Date.now());
    const timer = setInterval(updateClock, 1000);
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, []);

  useEffect(() => {
    if (!editorExpanded) return;
    const handleExpandedKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      setEditorExpanded(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleExpandedKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleExpandedKey);
    };
  }, [editorExpanded]);

  const handleCellChange = (addr: string, data: Partial<CellData>) => {
    const address = addr.toUpperCase();
    const previous = draftController.getSnapshot().sheet;
    updateDraft({
      sheet: {
        ...previous,
        [address]: {
          ...(previous[address] || { raw: '' }),
          ...data,
        },
      },
    });
  };

  const submitClarification = (questionId: string, optionId: string) => {
    sound.playClick();
    updateDraft({
      clarificationAnswers: {
        ...draftController.getSnapshot().clarificationAnswers,
        [questionId]: optionId,
      },
    }, true);
  };

  const acceptScopeChange = (description: string) => {
    if (draftController.getSnapshot().acceptedScopeChanges.includes(description)) return;
    sound.playClick();
    updateDraft({
      acceptedScopeChanges: [...draftController.getSnapshot().acceptedScopeChanges, description],
    }, true);
  };

  const handleFinishCase = async () => {
    if (submissionInFlightRef.current) return;
    submissionInFlightRef.current = true;
    setIsEvaluating(true);
    sound.playClick();
    commitActiveEditor();
    flushPendingCaseWork();
    const submittedDraft = draftController.getSnapshot();

    try {
      const completion = await completeCaseWork(caseItem.id);
      if (!mountedRef.current) return;
      if (!completion) throw new Error('Case state changed while evaluation was running');
      const review = completion.evaluation;
      setCaseReview(review);

      if (review.blockers.length > 0) {
        sound.playError();
        setShowCompleteModal(false);
        addErrorLog({
          levelId: caseItem.id,
          levelTitle: caseItem.title,
          module: caseItem.module,
          tier: caseItem.tier,
          userAttempt: submittedDraft.handoverNote.trim().slice(0, 120) || '(pesan serah terima kosong)',
          mistakeDescription: review.blockers[0],
          explanation: 'Kasus dinilai setelah seluruh klarifikasi dijawab, perubahan lingkup yang telah tiba diterima, dan pesan serah terima ditulis sendiri.',
        });
        return;
      }

      sound.playSuccess();
      confetti({ particleCount: 70, spread: 60 });
      setShowCompleteModal(true);
    } catch {
      if (!mountedRef.current) return;
      sound.playError();
      setShowCompleteModal(false);
      setCaseReview({
        blockers: ['Penilaian atau penyimpanan serah terima belum selesai. Periksa berkas kerja, lalu coba kirim kembali.'],
        notes: [],
        rubric: { ...UNMEASURED_RUBRIC },
        evidence: {},
      });
    } finally {
      submissionInFlightRef.current = false;
      if (mountedRef.current) setIsEvaluating(false);
    }
  };

  const deadline = formatCaseDeadline(work.deadlineAt, now);
  const taskNarration = caseItem.emails?.[0]?.body || caseItem.summary;
  const taskCharacter = CHARACTERS[caseItem.character];
  const renderActiveEditor = () => {
    switch (activeEditorModule) {
      case 'web':
        return (
          <WebPreviewEditor
            html={htmlData}
            css={cssData}
            onHtmlChange={(html) => updateDraft({ html })}
            onCssChange={(css) => updateDraft({ css })}
            readOnly={isEvaluating}
          />
        );
      case 'coding':
        return <CodeScriptEditor code={codeData} onChange={(code) => updateDraft({ code })} testCases={caseItem.testCases?.filter((t) => !t.hidden)} readOnly={isEvaluating} />;
      case 'word':
        return <WordDocumentEditor content={wordData} onChange={(word) => updateDraft({ word })} readOnly={isEvaluating} />;
      default:
        return <SpreadsheetEditor grid={sheetData} onCellChange={handleCellChange} readOnly={isEvaluating} />;
    }
  };
  const scopeChanges = getCaseScopeChanges(caseItem);
  const reachedScopeChanges = getReachedScopeChanges(scopeChanges, work.startedAt, now);
  const pendingScopeChangeCount = getUnacceptedReachedScopeChanges(
    scopeChanges,
    work.startedAt,
    acceptedScopeChanges,
    now,
  ).length;

  return (
    <div ref={workspaceRef} className="app-workspace flex flex-col w-full max-w-7xl mx-auto pb-4 gap-3">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3 sm:px-5 py-2.5 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-start sm:items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={closeCaseFile}
            className="inline-flex items-center justify-center min-w-11 min-h-11 p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 cursor-pointer transition shrink-0"
            aria-label="Kembali ke daftar kasus"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-amber-800 break-words">Kasus Nyata, {caseItem.industry}</p>
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 break-words">{caseItem.title}</h1>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveMobileTab('editor');
              setEditorExpanded(true);
            }}
            className="ml-auto inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition cursor-pointer shrink-0"
            aria-label="Perbesar editor"
            title="Perbesar editor"
          >
            <Maximize2 className="w-4 h-4" />
            <span className="hidden lg:inline">Lebarkan</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 w-full sm:w-auto">
          <div
            role="timer"
            aria-label={`Tenggat kasus. ${deadline.label}`}
            className={`flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded-lg w-full sm:w-auto ${
              deadline.overdue ? 'text-rose-700 bg-rose-50' : 'text-slate-600 bg-slate-100'
            }`}
            title={`Tenggat: ${new Date(work.deadlineAt).toLocaleString('id-ID')}`}
          >
            <Clock className={`w-3.5 h-3.5 ${deadline.overdue ? 'text-rose-700' : 'text-amber-700'}`} />
            <span>{deadline.label}</span>
          </div>

          {/* Mobile Tab Switcher */}
          <div role="group" aria-label="Bagian kasus" className="flex lg:hidden items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveMobileTab('brief')}
              aria-pressed={activeMobileTab === 'brief'}
              className={`min-h-11 px-2.5 rounded-lg transition cursor-pointer ${
                activeMobileTab === 'brief' ? 'bg-white shadow-xs text-slate-900 font-bold' : 'text-slate-600'
              }`}
            >
              Briefing
            </button>
            <button
              type="button"
              onClick={() => setActiveMobileTab('editor')}
              aria-pressed={activeMobileTab === 'editor'}
              className={`min-h-11 px-2.5 rounded-lg transition cursor-pointer ${
                activeMobileTab === 'editor' ? 'bg-white shadow-xs text-slate-900 font-bold' : 'text-slate-600'
              }`}
            >
              Editor
            </button>
            <button
              type="button"
              onClick={() => setActiveMobileTab('handover')}
              aria-pressed={activeMobileTab === 'handover'}
              className={`min-h-11 px-2.5 rounded-lg transition cursor-pointer ${
                activeMobileTab === 'handover' ? 'bg-white shadow-xs text-slate-900 font-bold' : 'text-slate-600'
              }`}
            >
              Serah Terima
            </button>
          </div>

          <button
            type="button"
            onClick={handleFinishCase}
            disabled={isEvaluating}
            aria-busy={isEvaluating}
            className="flex items-center gap-1.5 min-h-11 px-3 sm:px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer shrink-0 disabled:cursor-wait disabled:opacity-70"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span className="hidden sm:inline">{isEvaluating ? 'Menilai Serah Terima...' : 'Kirim Serah Terima'}</span>
            <span className="sm:hidden">{isEvaluating ? 'Menilai...' : 'Kirim'}</span>
          </button>
          {isEvaluating && (
            <span role="status" aria-live="polite" className="sr-only">
              Sedang menilai serah terima. Editor dikunci sementara hingga hasil penilaian tersedia.
            </span>
          )}
        </div>
      </div>

      <TaskBrief
        briefKey={caseItem.id}
        text={taskNarration}
        title="Brief Kasus Nyata"
        character={taskCharacter}
        className="mb-3"
      />

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 min-h-0 overflow-hidden">
        {/* Left Column: Brief Channels (WhatsApp/Email/VoiceNote), Clarifications & Handover Note (4 Cols) */}
        <div
          className={`lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col gap-4 overflow-y-auto min-h-0 ${
            activeMobileTab === 'brief' || activeMobileTab === 'handover' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {taskCharacter && taskNarration && (
            <CharacterSpeechControls
              character={taskCharacter}
              text={taskNarration}
              muted={isEvaluating}
              className="bg-emerald-50/70 border-emerald-200"
            />
          )}

          {/* Email Channel */}
          {caseItem.emails && caseItem.emails.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700 flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-blue-600" />
                  <span>{caseItem.emails[0]?.from}</span>
                </span>
                <span>{caseItem.emails[0]?.timestamp}</span>
              </div>
              <div className="font-bold text-xs text-slate-900">{caseItem.emails[0]?.subject}</div>
              <p className="text-xs text-slate-600 leading-relaxed bg-white p-3 rounded-xl border border-slate-200/50">
                "{caseItem.emails[0]?.body}"
              </p>
            </div>
          )}

          {/* Voice Note Transcript Channel */}
          {caseItem.voiceNotes && caseItem.voiceNotes.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <div className="flex items-center justify-between text-xs text-emerald-800">
                <span className="font-bold flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-emerald-700 animate-pulse" />
                  <span>Voice Note: {caseItem.voiceNotes[0].speaker} ({caseItem.voiceNotes[0].duration})</span>
                </span>
              </div>
              <div className="p-2.5 bg-white rounded-xl border border-emerald-200/60 text-xs text-emerald-950 italic">
                "{caseItem.voiceNotes[0].transcript}"
              </div>
            </div>
          )}

          {/* Internal Team Chat (Multi-Party Interests) */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
              <span>Diskusi Tim Internal (Multi-Pihak)</span>
            </div>
            <div className="space-y-2">
              {caseItem.chats.map((chat, idx) => (
                <div key={idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                    <span>{chat.sender} {chat.role ? `(${chat.role})` : ''}</span>
                    <span className="text-slate-500 font-normal">{chat.time}</span>
                  </div>
                  <div className="text-slate-600 mt-1">{chat.message}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Clarification Box */}
          {caseItem.clarifyingQuestions.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <HelpCircle className="w-3.5 h-3.5 text-amber-700" />
                <span>Pertanyaan Klarifikasi Ambigu</span>
              </div>
              {caseItem.clarifyingQuestions.map((question, questionIndex) => {
                const selectedOptionId = clarificationAnswers[question.id];
                const selectedOption = question.options.find((option) => option.id === selectedOptionId);
                return (
                  <div key={question.id} className="space-y-2">
                    <p className="text-xs font-semibold text-amber-950">
                      {questionIndex + 1}. {question.question}
                    </p>
                    <div
                      role="group"
                      aria-label={question.question}
                      className="space-y-1.5"
                    >
                      {question.options.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => submitClarification(question.id, option.id)}
                          disabled={isEvaluating}
                          aria-pressed={selectedOptionId === option.id}
                          className={`w-full text-left p-2.5 rounded-xl border text-xs transition cursor-pointer disabled:cursor-wait disabled:opacity-70 ${
                            selectedOptionId === option.id
                              ? 'bg-amber-600 text-white border-amber-600 font-semibold shadow-xs'
                              : 'bg-white hover:bg-amber-100/50 text-slate-700 border-amber-200/60'
                          }`}
                        >
                          {option.text}
                        </button>
                      ))}
                    </div>
                    {selectedOption?.bossResponse && (
                      <div className="p-2.5 rounded-xl bg-white border border-amber-300 text-xs text-amber-950 font-medium">
                        <span className="font-bold">Balasan Klien: </span>
                        {selectedOption.bossResponse}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Reached Scope Changes */}
          {reachedScopeChanges.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-orange-50 border border-orange-200 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-orange-900">
                <AlertTriangle className="w-3.5 h-3.5 text-orange-700" />
                <span>Perubahan Lingkup yang Telah Tiba</span>
              </div>
              <p className="text-[11px] text-orange-800">
                Setiap perubahan di bawah ini harus diterima secara eksplisit sebelum serah terima.
              </p>
              {reachedScopeChanges.map((change) => {
                const accepted = acceptedScopeChanges.includes(change.description);
                return (
                  <div key={`${change.hour}:${change.description}`} className="p-2.5 rounded-xl bg-white border border-orange-200 space-y-2">
                    <p className="text-xs font-semibold text-slate-900">{formatScopeChangeTime(change.hour)}: {change.description}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold">Dampak: </span>{change.impact}
                    </p>
                    <button
                      type="button"
                      onClick={() => acceptScopeChange(change.description)}
                      disabled={accepted || isEvaluating}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-11 w-full px-3 rounded-xl text-xs font-bold transition ${
                        accepted
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-default'
                          : 'bg-orange-700 hover:bg-orange-800 text-white cursor-pointer disabled:cursor-wait disabled:opacity-70'
                      }`}
                    >
                      {accepted && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {accepted ? 'Perubahan Diterima' : 'Terima Perubahan'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Handover Note Summary Box */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Send className="w-3.5 h-3.5 text-indigo-600" />
              <span>Pesan Ringkasan Serah Terima Pekerjaan:</span>
            </div>
            {pendingScopeChangeCount > 0 && (
              <p className="text-[11px] text-orange-800 bg-orange-50 border border-orange-200 rounded-lg p-2">
                Masih ada {pendingScopeChangeCount} perubahan lingkup yang harus diterima.
              </p>
            )}
            {deadline.overdue && (
              <p className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg p-2">
                Tenggat sudah lewat. Serah terima tetap dapat dinilai tanpa perpanjangan waktu.
              </p>
            )}
            <textarea
              aria-label="Pesan ringkasan serah terima"
              value={handoverNote}
              onChange={(event) => updateDraft({ handoverNote: event.target.value })}
              disabled={isEvaluating}
              className="w-full h-20 p-2 rounded-xl bg-white border border-slate-200 text-xs outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 disabled:cursor-wait"
              placeholder="Tulis ringkasan hasil pekerjaan untuk atasan..."
            />
          </div>
        </div>

        {/* Right Column: Workbook or Web Preview (8 Cols) */}
        <div
          data-editor-expanded={editorExpanded ? 'true' : undefined}
          inert={isEvaluating}
          aria-busy={isEvaluating}
          className={
            editorExpanded
              ? 'fixed inset-0 z-40 flex flex-col gap-2 h-dvh w-screen bg-slate-900 p-2 sm:p-3 overflow-hidden safe-bottom'
              : `lg:col-span-8 flex flex-col h-full min-h-0 overflow-hidden ${
                  activeMobileTab === 'editor' ? 'flex' : 'hidden lg:flex'
                }`
          }
        >
          {editorExpanded && (
            <div className="flex items-center justify-between gap-2 text-white shrink-0 px-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <Maximize2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-xs font-bold truncate">Mode Editor Lebar</span>
                <span className="text-[11px] text-slate-600 hidden sm:inline truncate">
                  Tekan Esc untuk menutup
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditorExpanded(false)}
                className="inline-flex items-center gap-1.5 min-h-11 px-3 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
                aria-label="Perkecil editor"
              >
                <Minimize2 className="w-4 h-4" />
                Perkecil
              </button>
            </div>
          )}
          <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
            {requiredEditorModules.length > 1 && (
              <div role="group" aria-label="Pilih deliverable kasus" className="flex flex-wrap gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl shrink-0">
                {requiredEditorModules.map((module) => (
                  <button
                    key={module}
                    type="button"
                    onClick={() => setActiveEditorModule(module)}
                    aria-pressed={activeEditorModule === module}
                    className={`min-h-11 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                      activeEditorModule === module
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:bg-white/60'
                    }`}
                  >
                    {({ excel: 'Excel', word: 'Word', web: 'Web', coding: 'JavaScript' } as Record<ModuleType, string>)[module]}
                  </button>
                ))}
              </div>
            )}
            <ErrorBoundary fallbackTitle="Editor Kasus Mengalami Kendala">
              {renderActiveEditor()}
            </ErrorBoundary>
          </div>
        </div>
      </div>

      {/* Rejected handover: every blocker remains actionable without leaving the workspace. */}
      {caseReview && caseReview.blockers.length > 0 && (
        <ModalDialog
          labelledBy="case-rejection-title"
          describedBy="case-rejection-description"
          onDismiss={() => {
            sound.playClick();
            setCaseReview(null);
          }}
        >
          <div className="text-center">
            <div className="inline-flex p-3 bg-rose-100 rounded-full text-rose-600 mx-auto mb-2">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h3 id="case-rejection-title" className="text-xl font-extrabold text-slate-900">Serah Terima Belum Bisa Diterima</h3>
            <p id="case-rejection-description" className="text-xs text-slate-500 mt-0.5">
              Lengkapi persyaratan berikut untuk kasus {caseItem.title}, lalu kirim kembali.
            </p>
          </div>

          <div className="space-y-1.5">
            {caseReview.blockers.map((blocker, idx) => (
              <p
                key={idx}
                className="p-2.5 rounded-xl border text-xs leading-relaxed bg-rose-50 border-rose-200 text-rose-900 min-h-[44px] flex items-start"
              >
                {blocker}
              </p>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setCaseReview(null);
            }}
            className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs transition cursor-pointer min-h-[44px]"
          >
            Lanjut Kerjakan Kasus
          </button>
        </ModalDialog>
      )}

      {/* Completion & Debrief Modal */}
      {showCompleteModal && (
        <ModalDialog
          labelledBy="case-approval-title"
          describedBy="case-approval-description"
          onDismiss={() => setShowCompleteModal(false)}
        >
          <div className="text-center">
            <div className="inline-flex p-3 bg-emerald-100 rounded-full text-emerald-700 mx-auto mb-2">
              <Award className="w-8 h-8" />
            </div>
            <h3 id="case-approval-title" className="text-xl font-extrabold text-slate-900">Serah Terima Kasus Disetujui!</h3>
            <p id="case-approval-description" className="text-xs text-slate-500 mt-0.5">
              Solusimu dan pesan serah terima telah diterima baik oleh {caseItem.clientName}.
            </p>
          </div>

          {/* 5-Dimension Rubric Scoring - hanya dimensi yang benar-benar diukur */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-900">
              <span>Skor 5 Dimensi</span>
              <span className="text-[10px] text-slate-500">Rubrik Penilaian</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-center text-xs">
              {RUBRIC_DIMENSIONS.map((dimension) => {
                const score = caseReview?.rubric[dimension] ?? null;
                return (
                  <div key={dimension} className="p-2 rounded-xl bg-slate-50 border border-slate-200/60">
                    <span className="text-slate-600 text-[11px] block">{RUBRIC_LABELS[dimension]}</span>
                    <div className={`font-bold text-xs ${score === null ? 'text-slate-500' : 'text-slate-800'}`}>
                      {score === null ? 'Belum diukur' : `${score}%`}
                    </div>
                  </div>
                );
              })}
            </div>
            {caseReview && RUBRIC_DIMENSIONS.some((dimension) => (caseReview.evidence[dimension]?.length ?? 0) > 0) && (
              <details className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
                <summary className="font-bold text-slate-800 cursor-pointer">Bukti di balik skor</summary>
                <div className="mt-2 space-y-2">
                  {RUBRIC_DIMENSIONS.filter((dimension) => (caseReview.evidence[dimension]?.length ?? 0) > 0).map((dimension) => (
                    <div key={dimension}>
                      <p className="font-semibold text-slate-700">{RUBRIC_LABELS[dimension]}</p>
                      <ul className="list-disc pl-4 mt-0.5 space-y-0.5 text-slate-600">
                        {caseReview.evidence[dimension]?.map((item, index) => <li key={index}>{item}</li>)}
                      </ul>
                    </div>
                  ))}
                </div>
              </details>
            )}
            <p className="text-[10px] text-slate-500">
              Dimensi bertuliskan "Belum diukur" belum dinilai otomatis pada kasus ini.
            </p>
          </div>

          {/* Catatan Penilaian */}
          {caseReview && caseReview.notes.length > 0 && (
            <div className="space-y-1.5">
              {caseReview.notes.map((note, idx) => (
                <p
                  key={idx}
                  className="p-2.5 rounded-xl border text-xs leading-relaxed bg-slate-50 border-slate-200 text-slate-700"
                >
                  {note}
                </p>
              ))}
            </div>
          )}

          {/* Debrief Catatan Mentor */}
          {caseItem.mentorDebrief && (
            <div className="p-4 bg-emerald-50/80 border border-emerald-200 rounded-2xl space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                <BookOpen className="w-4 h-4 text-emerald-700" />
                <span>Debrief: Catatan Mentor Portofolio</span>
              </div>
              <p className="text-emerald-950 leading-relaxed">
                <span className="font-semibold">Pelajaran Kunci: </span>
                {caseItem.mentorDebrief.keyTakeaway}
              </p>
              <p className="text-emerald-900 leading-relaxed">
                <span className="font-semibold">Konteks Industri: </span>
                {caseItem.mentorDebrief.industryContext}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setShowCompleteModal(false);
              closeCaseFile();
            }}
            className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs transition cursor-pointer mt-1 min-h-[44px]"
          >
            Kembali ke Daftar Kasus
          </button>
        </ModalDialog>
      )}
    </div>
  );
};
