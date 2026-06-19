'use client';

import { useEffect } from 'react';

const TOAST_SCROLL_STORAGE_KEY = 'research-feeds:toast-scroll-y';
const TOAST_QUERY_PARAMS = [
  'ai',
  'feedback',
  'ingest',
  'maintenance',
  'prefs',
  'source',
  'summary',
] as const;
const SCROLL_RESTORE_FALLBACK = 0;

function hasToastQuery(search: string): boolean {
  const params = new URLSearchParams(search);
  return TOAST_QUERY_PARAMS.some((name) => params.has(name));
}

function parseStoredScroll(value: string | null): number | null {
  if (value === null) {
    return null;
  }

  const scrollY = Number.parseInt(value, 10);
  return Number.isFinite(scrollY) ? Math.max(SCROLL_RESTORE_FALLBACK, scrollY) : null;
}

export function ToastScrollRestoration() {
  useEffect(() => {
    function rememberScrollBeforeFormSubmit() {
      window.sessionStorage.setItem(TOAST_SCROLL_STORAGE_KEY, String(window.scrollY));
    }

    document.addEventListener('submit', rememberScrollBeforeFormSubmit, true);

    if (hasToastQuery(window.location.search)) {
      const scrollY = parseStoredScroll(window.sessionStorage.getItem(TOAST_SCROLL_STORAGE_KEY));
      window.sessionStorage.removeItem(TOAST_SCROLL_STORAGE_KEY);
      if (scrollY !== null) {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: scrollY, behavior: 'auto' });
        });
      }
    }

    return () => {
      document.removeEventListener('submit', rememberScrollBeforeFormSubmit, true);
    };
  }, []);

  return null;
}
