import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { RotateCcw, SkipForward, X } from 'lucide-react';
import type { Character } from '../../types';
import { useSettings } from '../../features/settings/useSettings';
import { CharacterAvatar } from '../character/CharacterAvatar';

interface TaskBriefProps {
  briefKey: string;
  text: string;
  title?: string;
  character?: Pick<Character, 'id' | 'name'>;
  className?: string;
}

const TYPE_SPEED_MS: Record<string, number> = {
  slow: 48,
  normal: 30,
  fast: 16,
  instant: 0,
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ));

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return reduced;
}

function useMobileViewport() {
  const [isMobile, setIsMobile] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches
  ));

  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return isMobile;
}

export const TaskBrief: React.FC<TaskBriefProps> = ({
  briefKey,
  text,
  title = 'Brief Tugas',
  character,
  className = '',
}) => {
  const { settings } = useSettings();
  const reducedMotion = useReducedMotion();
  const isMobile = useMobileViewport();
  const speed = TYPE_SPEED_MS[String(settings.story_text_speed ?? 'fast')] ?? 16;
  const characters = useMemo(() => Array.from(text.trim()), [text]);
  const [visibleCount, setVisibleCount] = useState(() => speed === 0 || reducedMotion ? characters.length : 0);
  const [run, setRun] = useState(0);
  const [dismissedBriefKey, setDismissedBriefKey] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const typingTimerRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const textId = useId();
  const dismissed = dismissedBriefKey === briefKey;
  const complete = visibleCount >= characters.length;
  const animated = speed > 0 && !reducedMotion && !complete;

  useEffect(() => {
    if (typingTimerRef.current !== null) {
      window.clearInterval(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (!isMobile) return;
    if (speed === 0 || reducedMotion) {
      setVisibleCount(characters.length);
      return;
    }

    setVisibleCount(0);
    let count = 0;
    typingTimerRef.current = window.setInterval(() => {
      count += 1;
      setVisibleCount(Math.min(count, characters.length));
      if (count >= characters.length && typingTimerRef.current !== null) {
        window.clearInterval(typingTimerRef.current);
        typingTimerRef.current = null;
      }
    }, speed);
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearInterval(typingTimerRef.current);
        typingTimerRef.current = null;
      }
    };
  }, [briefKey, text, speed, reducedMotion, characters.length, run, isMobile]);

  useEffect(() => {
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (!isMobile || dismissed || !complete || paused) return;

    const holdMs = Math.max(2400, Math.min(6000, characters.length * 35));
    dismissTimerRef.current = window.setTimeout(() => {
      setDismissedBriefKey(briefKey);
      dismissTimerRef.current = null;
    }, holdMs);
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, [briefKey, characters.length, complete, dismissed, isMobile, paused]);

  if (!isMobile || dismissed) return null;

  const handleToggleTyping = () => {
    if (complete) {
      setRun((value) => value + 1);
      return;
    }
    if (typingTimerRef.current !== null) {
      window.clearInterval(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    setVisibleCount(characters.length);
  };

  return (
    <section
      className={`overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50 shadow-sm md:hidden dark:border-emerald-800 dark:bg-emerald-950/40 ${className}`}
      aria-labelledby={`${textId}-title`}
      data-testid="task-brief"
      data-brief-key={briefKey}
      data-typing={animated}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setPaused(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') setPaused(false);
      }}
      onFocusCapture={(event) => {
        if ((event.target as HTMLElement).matches(':focus-visible')) setPaused(true);
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <div className="flex items-center justify-between gap-3 border-b border-emerald-200/70 px-4 py-3 dark:border-emerald-800/70">
        <div className="flex min-w-0 items-center gap-3">
          {character && <CharacterAvatar id={character.id} size="sm" />}
          <div className="min-w-0">
            <h2 id={`${textId}-title`} className="text-sm font-black text-emerald-950 dark:text-emerald-100">
              {title}
            </h2>
            {character && (
              <p className="truncate text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                {character.name} • Maju Sejahtera
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {speed > 0 && !reducedMotion && characters.length > 0 && (
            <button
              type="button"
              onClick={handleToggleTyping}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-emerald-800 transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:text-emerald-200 dark:hover:bg-emerald-900"
              aria-label={complete ? `Ulangi animasi ${title}` : `Tampilkan seluruh ${title}`}
              title={complete ? 'Ulangi ketik' : 'Tampilkan semua'}
            >
              {complete ? <RotateCcw className="h-4 w-4" /> : <SkipForward className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissedBriefKey(briefKey)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-emerald-800 transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:text-emerald-200 dark:hover:bg-emerald-900"
            aria-label={`Tutup ${title}`}
            title="Tutup brief"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="relative min-h-24 px-4 py-3">
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-emerald-950 dark:text-emerald-50" aria-hidden="true">
          {characters.slice(0, visibleCount).join('')}
          {animated && <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-emerald-600 align-text-bottom dark:bg-emerald-300" />}
        </p>
        <p id={textId} className="sr-only">{text.trim()}</p>
      </div>
    </section>
  );
};
