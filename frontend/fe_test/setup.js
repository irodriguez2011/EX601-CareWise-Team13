import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { clearErrorLog } from '../src/utils/errorLog';

// distortion-waves draws with WebGL 2, which jsdom doesn't have. This stand-in shows the view
// the real component would end on, and says which one, so tests can follow the flow.
vi.mock('distortion-waves', async () => {
  const { createElement } = await import('react');
  return {
    DistortionWave: ({ children, revealedContent, revealed, overlay, className, palette }) => createElement(
      'div', {
        className, 'data-testid': 'distortion-wave', 'data-revealed': String(Boolean(revealed)),
        'data-palette': typeof palette === 'string' ? palette : undefined,
      },
      revealed && revealedContent ? revealedContent : children, overlay),
  };
});

afterEach(() => {
  cleanup();
  clearErrorLog();
  window.localStorage.clear();                     // saved settings (theme, panel width…)
  delete document.documentElement.dataset.theme;
});
