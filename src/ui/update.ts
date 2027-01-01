/**
 * New versions of the game. The service worker serves the copy it holds and downloads the new one behind it:
 * this page goes on with the old one until it is loaded again. Here we notice, so that the start menu can
 * reload by itself and a game in progress can offer to (see UpdateCover and UpdateBar).
 */
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { PRESENTATION } from '@/data/presentation';

declare const __BUILD_TIME__: string;

/** When this version was built (ms): at a publication, minutes before it goes online. */
export const BUILD_TIME = Date.parse(__BUILD_TIME__);

/** `loading`: a new version is being downloaded. `ready`: loading the page again shows it. */
export type UpdateStatus = 'none' | 'loading' | 'ready';

export const updateStore = createStore<{ status: UpdateStatus }>()(() => ({ status: 'none' }));

export function useUpdateStatus(): UpdateStatus {
  return useStore(updateStore, (s) => s.status);
}

/** Registers the service worker and follows its versions. Returns a function that looks for a new one. */
export async function followVersions(
  container: ServiceWorkerContainer,
  url: string,
  set: (status: UpdateStatus) => void,
): Promise<() => void> {
  // With no worker behind the page it comes from the network: the first worker is not an update.
  let controlled = container.controller !== null;
  let ready = false;
  container.addEventListener('controllerchange', () => {
    if (controlled) {
      ready = true;
      set('ready');
    }
    controlled = true;
  });
  const registration = await container.register(url);
  const follow = (worker: ServiceWorker | null) => {
    if (!worker || !controlled || ready) return;
    set('loading');
    worker.addEventListener('statechange', () => {
      // The download failed: the game goes on with the version it has.
      if (worker.state === 'redundant' && !ready) set('none');
    });
  };
  registration.addEventListener('updatefound', () => follow(registration.installing));
  follow(registration.installing);
  // Offline there is nothing to look for.
  return () => void registration.update().catch(() => undefined);
}

export function startUpdates(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  void followVersions(navigator.serviceWorker, `${import.meta.env.BASE_URL}sw.js`, (status) =>
    updateStore.setState({ status }),
  ).then(
    (check) => {
      check();
      window.setInterval(check, PRESENTATION.interface.update.checkMinutes * 60_000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
    // No worker (private window, blocked storage): the page always comes from the network.
    () => undefined,
  );
}

const RESUME_KEY = 'ultras.resume';

/** Loads the page again; with a slot, the new version opens that game. */
export function reloadGame(resumeSlot?: string): void {
  try {
    if (resumeSlot !== undefined) sessionStorage.setItem(RESUME_KEY, resumeSlot);
  } catch {
    // Without the storage the game is one press away, on Resume.
  }
  window.location.reload();
}

/** The game to open after an update, once. */
export function takeResumeSlot(): string | null {
  try {
    const slot = sessionStorage.getItem(RESUME_KEY);
    sessionStorage.removeItem(RESUME_KEY);
    return slot;
  } catch {
    return null;
  }
}
