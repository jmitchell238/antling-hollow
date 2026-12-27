/** A new version is switched on only at a safe moment: just after opening, or when the game is put away. */
import { registerSW } from 'virtual:pwa-register';

export function startUpdates(flush: () => Promise<void>): void {
  const opened = Date.now();
  let waiting = false;
  let apply: (reload?: boolean) => Promise<void>;
  const applyNow = (): void => {
    if (!waiting) return;
    waiting = false;
    void flush().then(() => apply(true));
  };
  apply = registerSW({
    immediate: true,
    onNeedRefresh() {
      waiting = true;
      if (Date.now() - opened < 5000 || document.visibilityState === 'hidden') applyNow();
    },
    onRegisteredSW(_url, reg) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') applyNow();
        else void reg?.update().catch(() => undefined);
      });
    },
  });
}
