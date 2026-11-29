import React, { useEffect, useRef, useState } from 'react';
import initSqlJs, { SqlJsStatic } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { D4_SQL_CONSTANTS } from '../../content/skills/d4-data-sql/constants';
import { D4_SQL_PRACTICE_EXERCISES } from '../../content/skills/d4-data-sql/quizzes';
import {
  assertReadOnlySelect,
  createPracticeDatabase,
  normalizeSqlResult,
  sqlResultsMatch,
} from '../../content/skills/d4-data-sql/sqlPractice';

interface SqlPracticeEngineProps {
  onComplete: (result: { score: number }) => void;
  exerciseIds?: readonly string[];
}

const ALL_PRACTICE_EXERCISES = D4_SQL_PRACTICE_EXERCISES;

export const SqlPracticeEngine: React.FC<SqlPracticeEngineProps> = ({ onComplete, exerciseIds }) => {
  const practiceExercises = exerciseIds
    ? exerciseIds.flatMap((id) => {
      const exercise = ALL_PRACTICE_EXERCISES.find((item) => item.id === id);
      return exercise ? [exercise] : [];
    })
    : ALL_PRACTICE_EXERCISES;
  const [sqlEngine, setSqlEngine] = useState<SqlJsStatic | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [sql, setSql] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [scores, setScores] = useState<boolean[]>(() => practiceExercises.map(() => false));
  const [loadAttempt, setLoadAttempt] = useState(0);
  const completedRef = useRef(false);

  useEffect(() => {
    let active = true;
    initSqlJs({ locateFile: () => wasmUrl })
      .then((SQL) => {
        if (!active) return;
        setSqlEngine(SQL);
        setLoading(false);
      })
      .catch((reason) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Mesin SQLite tidak dapat dimuat.');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const exercise = practiceExercises[exerciseIndex];

  const runCheck = () => {
    if (!sqlEngine || !exercise || completedRef.current) return;
    setError(null);
    setFeedback(null);
    if (!sql.trim()) {
      setFeedback('Tulis kueri dulu');
      return;
    }
    const keyDatabase = createPracticeDatabase(sqlEngine);
    const studentDatabase = createPracticeDatabase(sqlEngine);
    try {
      assertReadOnlySelect(sql);
      const key = normalizeSqlResult(keyDatabase, exercise.answer);
      const student = normalizeSqlResult(studentDatabase, sql);
      if (sqlResultsMatch(key, student, 'requiredColumns' in exercise ? exercise.requiredColumns : undefined)) {
        const nextScores = [...scores];
        nextScores[exerciseIndex] = true;
        setScores(nextScores);
        const passed = nextScores.filter(Boolean).length;
        setFeedback(`Benar. Hasil kueri sama dengan kunci, dengan ${key.values.length} baris dan ${key.columns.length} kolom.`);
        if (passed === practiceExercises.length && !completedRef.current) {
          completedRef.current = true;
          onComplete({ score: 100 });
        }
      } else {
        setFeedback('Belum sama. Bandingkan kolom, urutan baris, dan agregasi hasil kueri dengan instruksi latihan.');
      }
    } catch (reason) {
      setFeedback(reason instanceof Error ? `Kueri gagal dijalankan: ${reason.message}` : 'Kueri gagal dijalankan.');
    } finally {
      keyDatabase.close();
      studentDatabase.close();
    }
  };

  if (loading) return <div className="p-4 text-xs font-bold text-slate-600">Memuat mesin SQLite lokal dan data latihan...</div>;
  if (practiceExercises.length === 0) return <div role="alert" className="p-4 text-xs font-bold text-rose-700">Latihan SQL ini belum memiliki skenario.</div>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-black text-slate-900">Latihan SQL Ketik</div>
          <div className="text-[11px] text-slate-500">{D4_SQL_CONSTANTS.sales.length} baris lokal, tanpa jaringan</div>
        </div>
        <div className="text-[11px] font-bold text-slate-700">{scores.filter(Boolean).length}/{practiceExercises.length} lulus</div>
      </div>
      {error && (
        <div role="alert" className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>Mesin SQLite gagal dimuat. Data latihan tetap aman.</span>
          <button type="button" onClick={() => { setError(null); setLoading(true); setLoadAttempt((value) => value + 1); }} className="min-h-11 px-3 rounded-lg bg-rose-700 text-white font-bold shrink-0">
            Coba Lagi
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {practiceExercises.map((item, index) => (
          <button key={item.title} type="button" onClick={() => { setExerciseIndex(index); setSql(''); setFeedback(null); }} className={`p-2 rounded-xl text-left text-[11px] border ${exerciseIndex === index ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
            {index + 1}. {item.title} {scores[index] ? '✓' : ''}
          </button>
        ))}
      </div>
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
        <div className="text-xs font-bold text-slate-900">{exercise.title}</div>
        <p className="text-xs text-slate-600 mt-1">{exercise.prompt}</p>
      </div>
      <label className="block text-xs font-bold text-slate-700" htmlFor="sql-query-editor">Kueri SQL</label>
      <textarea id="sql-query-editor" value={sql} onChange={(event) => setSql(event.target.value)} rows={7} className="w-full rounded-xl border border-slate-300 bg-slate-950 text-slate-100 p-3 font-mono text-xs" spellCheck={false} />
      <button type="button" onClick={runCheck} disabled={!sqlEngine || completedRef.current} className="min-h-11 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black disabled:opacity-40 disabled:cursor-not-allowed">Jalankan dan Bandingkan</button>
      {!feedback && <div className="text-[11px] text-slate-500">Belum ada hasil kueri.</div>}
      {feedback && <div role="status" aria-live="polite" className="p-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-700">{feedback}</div>}
    </div>
  );
};
