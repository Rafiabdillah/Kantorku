export function canRegisterServiceWorker(protocol: string, userAgent: string): boolean {
  return (
    (protocol === 'http:' || protocol === 'https:') &&
    !/\bElectron\b/i.test(userAgent)
  );
}

/**
 * Register relative to Vite's configured base so Pages repository sub-paths
 * and packaged file:// builds do not accidentally request /sw.js at the origin
 * root. Electron/file contexts never register a service worker.
 */
export function registerPWA(
  onUpdateReady: (registration: ServiceWorkerRegistration) => void,
): (() => void) | undefined {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !canRegisterServiceWorker(window.location.protocol, navigator.userAgent)
  ) {
    return undefined;
  }

  const serviceWorker = navigator.serviceWorker;
  const baseUrl = new URL(import.meta.env.BASE_URL, window.location.href);
  const scriptUrl = new URL('sw.js', baseUrl).href;
  const trackedWorkers = new Set<ServiceWorker>();
  const cleanups: Array<() => void> = [];
  let disposed = false;

  serviceWorker.register(scriptUrl, { scope: baseUrl.href }).then((registration) => {
    // React StrictMode can mount, clean up, and mount again before register()
    // resolves. Keep the worker installed, but do not retain stale listeners.
    if (disposed) return;

    const reportWaitingWorker = (worker: ServiceWorker | null) => {
      if (worker?.state === 'installed' && serviceWorker.controller) {
        onUpdateReady(registration);
      }
    };

    const trackWorker = (worker: ServiceWorker | null) => {
      if (!worker || trackedWorkers.has(worker)) return;
      trackedWorkers.add(worker);
      const report = () => reportWaitingWorker(worker);
      worker.addEventListener('statechange', report);
      cleanups.push(() => worker.removeEventListener('statechange', report));
      report();
    };

    trackWorker(registration.waiting);
    trackWorker(registration.installing);

    const trackInstallingWorker = () => trackWorker(registration.installing);
    registration.addEventListener('updatefound', trackInstallingWorker);
    cleanups.push(() => registration.removeEventListener('updatefound', trackInstallingWorker));
  }).catch((error: unknown) => {
    // Offline support is optional; a registration failure must not block the app.
    if (!disposed) console.warn('KantorKu service worker could not be registered.', error);
  });

  return () => {
    disposed = true;
    for (const cleanup of cleanups) cleanup();
  };
}
