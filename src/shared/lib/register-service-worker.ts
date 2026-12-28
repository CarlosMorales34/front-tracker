// Never in `next dev`: there a worker only gets in the way of reloading. Without
// HTTPS (a LAN address) the browser has no service workers, which is fine.
export function registerServiceWorker(): void {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // The app works the same without it.
  });
}
