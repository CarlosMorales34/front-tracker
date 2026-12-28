// Keeps the screen on until the returned function runs. Browsers drop the lock
// when the app goes to the background, so it is asked again on return. Needs
// HTTPS or localhost.
interface Lock {
  release: () => Promise<void>;
}

export function holdScreenAwake(
  nav: { wakeLock?: { request: (type: 'screen') => Promise<Lock> } } | undefined = globalThis.navigator,
  doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'> | undefined = globalThis.document,
): () => void {
  const api = nav?.wakeLock;
  if (!api || !doc) return () => {};
  let lock: Lock | null = null;
  let closed = false;
  const request = async () => {
    try {
      const granted = await api.request('screen');
      if (closed) await granted.release();
      else lock = granted;
    } catch {
      // Refused (low battery, hidden page): the screen just behaves as usual.
    }
  };
  const onVisibility = () => {
    if (doc.visibilityState === 'visible') void request();
  };
  doc.addEventListener('visibilitychange', onVisibility);
  void request();
  return () => {
    closed = true;
    doc.removeEventListener('visibilitychange', onVisibility);
    lock?.release().catch(() => {});
    lock = null;
  };
}
