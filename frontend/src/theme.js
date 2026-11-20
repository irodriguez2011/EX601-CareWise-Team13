import { useCallback, useEffect, useState } from 'react';

// Light / dark / match the device. The choice is kept in this browser (localStorage) and
// applied as <html data-theme="light|dark">; src/tokens.css holds both palettes.
// index.html applies the saved choice before React loads, so the page never flashes.
export const THEMES = ['light', 'dark', 'system'];
const KEY = 'carewise-theme';
const EVENT = 'carewise-theme';

export function savedTheme() {
  try {
    const value = window.localStorage.getItem(KEY);
    return THEMES.includes(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

function systemPrefersDark() {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveTheme(choice) {
  if (choice === 'system') return systemPrefersDark() ? 'dark' : 'light';
  return choice;
}

export function applyTheme(choice) {
  document.documentElement.dataset.theme = resolveTheme(choice);
}

/** [choice, setChoice]: every component using it stays in step (sidebar + settings menu). */
export function useTheme() {
  const [choice, setChoiceState] = useState(savedTheme);

  useEffect(() => {
    applyTheme(choice);
    const sync = (e) => setChoiceState(e.detail);
    window.addEventListener(EVENT, sync);
    let media = null;
    const follow = () => applyTheme('system');
    if (choice === 'system' && typeof window.matchMedia === 'function') {
      media = window.matchMedia('(prefers-color-scheme: dark)');
      media.addEventListener?.('change', follow);
    }
    return () => {
      window.removeEventListener(EVENT, sync);
      media?.removeEventListener?.('change', follow);
    };
  }, [choice]);

  const setChoice = useCallback((next) => {
    try { window.localStorage.setItem(KEY, next); } catch { /* private mode: not kept */ }
    setChoiceState(next);
    window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  }, []);

  return [choice, setChoice];
}

/** The theme actually showing ('light' | 'dark'), following <html data-theme>. */
export function useResolvedTheme() {
  const read = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const [theme, setTheme] = useState(read);
  useEffect(() => {
    const watch = new MutationObserver(() => setTheme(read()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    setTheme(read());
    return () => watch.disconnect();
  }, []);
  return theme;
}

/** True when the device asks for less motion (then backgrounds stay still). */
export function prefersReducedMotion() {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
