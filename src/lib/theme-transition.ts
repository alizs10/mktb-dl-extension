import { flushSync } from 'react-dom';
import { isFirefox } from './browser';
import type { ThemeMode } from '@/shared/types';

/** Applies light/dark mode with Aure's expanding-circle View Transition on Chromium. */
export function triggerThemeTransition(
  newTheme: ThemeMode,
  event: React.MouseEvent,
  updateTheme: (theme: ThemeMode) => void | Promise<void>,
) {
  const applyClass = () => {
    const isDark =
      newTheme === 'dark' ||
      (newTheme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
  };

  if (
    !document.startViewTransition ||
    isFirefox ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    applyClass();
    void updateTheme(newTheme);
    return;
  }

  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  document.documentElement.style.setProperty('--x', `${x}px`);
  document.documentElement.style.setProperty('--y', `${y}px`);
  document.documentElement.style.setProperty('--radius', `${endRadius}px`);

  const transition = document.startViewTransition(() => {
    document.documentElement.classList.add('no-transitions');
    applyClass();
    flushSync(() => {
      void updateTheme(newTheme);
    });
  });

  transition.finished.finally(() => {
    document.documentElement.style.removeProperty('--x');
    document.documentElement.style.removeProperty('--y');
    document.documentElement.style.removeProperty('--radius');
    document.documentElement.classList.remove('no-transitions');
  });
}
