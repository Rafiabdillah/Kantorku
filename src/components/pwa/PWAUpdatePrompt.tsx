import { useEffect, useRef, useState } from 'react';
import type { FC } from 'react';
import { RefreshCw } from 'lucide-react';
import { registerPWA } from './serviceWorker';

export const PWAUpdatePrompt: FC = () => {
  const [waitingRegistration, setWaitingRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [updateError, setUpdateError] = useState(false);
  const acceptedUpdate = useRef(false);
  const pendingUpdateCleanup = useRef<(() => void) | null>(null);

  useEffect(() => registerPWA(setWaitingRegistration), []);
  useEffect(() => () => pendingUpdateCleanup.current?.(), []);

  if (!waitingRegistration) return null;

  const acceptUpdate = () => {
    if (acceptedUpdate.current) return;

    const registration = waitingRegistration;
    const worker = registration.waiting;
    const activeWorker = registration.active;
    if (!worker && !activeWorker) {
      setWaitingRegistration(null);
      return;
    }

    acceptedUpdate.current = true;
    setIsApplying(true);
    setUpdateError(false);
    let settled = false;
    let timeoutId: number | undefined;
    const reload = () => {
      if (settled) return;
      settled = true;
      cleanup();
      window.location.reload();
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      cleanup();
      acceptedUpdate.current = false;
      setIsApplying(false);
      setUpdateError(true);
    };
    const cleanup = () => {
      navigator.serviceWorker.removeEventListener('controllerchange', reload);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      if (pendingUpdateCleanup.current === cleanup) pendingUpdateCleanup.current = null;
    };

    // Reload is tied exclusively to this user action. Merely observing a
    // controllerchange elsewhere in the app never triggers a reload.
    navigator.serviceWorker.addEventListener('controllerchange', reload);
    pendingUpdateCleanup.current = cleanup;
    timeoutId = window.setTimeout(fail, 15000);

    if (!worker) {
      // Another tab may have activated the update and cleared waiting. Apply
      // that version here too, but still wait for an explicit click.
      if (activeWorker === navigator.serviceWorker.controller) reload();
      return;
    }

    try {
      worker.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      fail();
    }
  };

  return (
    <section
      role="status"
      aria-live="polite"
      aria-label="Pembaruan aplikasi tersedia"
      data-testid="pwa-update-prompt"
      className="fixed bottom-4 left-1/2 z-[80] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 rounded-2xl border border-emerald-400/40 bg-slate-900/98 p-4 text-slate-100 shadow-2xl"
    >
      <div className="flex items-start gap-3">
        <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold">Versi baru KantorKu siap digunakan</h2>
          <p className="mt-1 text-xs text-slate-300">
            Muat ulang sekarang untuk menerapkan pembaruan. Pekerjaan yang belum disimpan dapat hilang.
          </p>
          {updateError && (
            <p className="mt-2 text-xs text-amber-300">
              Pembaruan belum dapat diterapkan. Coba lagi.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={acceptUpdate}
              disabled={isApplying}
              className="min-h-[44px] rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-wait disabled:opacity-60"
            >
              {isApplying ? 'Menerapkan…' : 'Perbarui sekarang'}
            </button>
            <button
              type="button"
              onClick={() => {
                setWaitingRegistration(null);
                setUpdateError(false);
              }}
              disabled={isApplying}
              className="min-h-[44px] rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-60"
            >
              Nanti
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
