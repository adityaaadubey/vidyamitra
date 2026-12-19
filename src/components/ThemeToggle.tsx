import React from 'react';
import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types/app';

export const THEME_STORAGE_KEY = 'vidyamitra_theme';

export function applyThemeToDocument(theme: ThemeMode): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.classList.toggle('dark', theme === 'dark');

  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  if (metaScheme) {
    metaScheme.setAttribute('content', theme === 'dark' ? 'dark light' : 'light dark');
  }
  const metaColor = document.querySelector('meta[name="theme-color"]');
  if (metaColor) {
    metaColor.setAttribute('content', theme === 'dark' ? '#131314' : '#ffffff');
  }

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    window.localStorage.setItem('veyralabs_theme', theme);
  } catch {
    // Ignore quota errors
  }
}

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: (next: ThemeMode) => void;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ theme, onToggle }) => {
  const isDark = theme === 'dark';
  const next: ThemeMode = isDark ? 'light' : 'dark';

  return (
    <button
      type="button"
      onClick={() => onToggle(next)}
      className="gemini-icon-btn"
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      data-testid="theme-toggle"
    >
      {isDark ? (
        <Sun className="w-[18px] h-[18px]" strokeWidth={2} />
      ) : (
        <Moon className="w-[18px] h-[18px]" strokeWidth={2} />
      )}
    </button>
  );
};
