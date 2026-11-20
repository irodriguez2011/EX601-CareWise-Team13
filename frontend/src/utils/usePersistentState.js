import { useCallback, useEffect, useState } from 'react';

const EVENT = 'carewise-setting';

function load(key, initial) {
  try {
    const saved = window.localStorage.getItem(key);
    return saved === null ? initial : JSON.parse(saved);
  } catch {
    return initial;
  }
}

// useState that is also kept in this browser (localStorage), e.g. a panel's width or whether
// it is open. Every component using the same key stays in step (Settings and the panel it
// changes). Falls back to plain state when storage is off (private mode).
export default function usePersistentState(key, initial) {
  const [value, setValue] = useState(() => load(key, initial));

  useEffect(() => {
    const sync = (e) => { if (e.detail.key === key) setValue(e.detail.value); };
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, [key]);

  const save = useCallback((next) => {
    setValue((current) => {
      const resolved = typeof next === 'function' ? next(current) : next;
      try { window.localStorage.setItem(key, JSON.stringify(resolved)); } catch { /* not kept */ }
      queueMicrotask(() => window.dispatchEvent(new CustomEvent(EVENT, { detail: { key, value: resolved } })));
      return resolved;
    });
  }, [key]);

  return [value, save];
}
