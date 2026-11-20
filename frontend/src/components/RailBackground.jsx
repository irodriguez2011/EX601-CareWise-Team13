import { Suspense, lazy } from 'react';
import { useResolvedTheme } from '../theme';

// The animated gradient (dark navy, cyan, blue, deep purple, with grain) is a generated
// component (backgrounds/darkDeadlineGradient.js; don't edit it, regenerate it). It is large,
// so it only loads when dark mode is on.
const DarkGradient = lazy(() => import('./backgrounds/darkDeadlineGradient.js'));

// Fill the panel instead of keeping the gradient's own aspect ratio.
const FILL = { position: 'absolute', inset: 0, width: '100%', height: '100%', aspectRatio: 'auto' };

// Dark mode only: the animated gradient behind the Deadline panel, under a light scrim so the
// text stays readable. It is decorative (hidden from screen readers). The gradient itself
// stops for devices set to reduce motion and while it is off screen.
export default function RailBackground() {
  const theme = useResolvedTheme();
  if (theme !== 'dark') return null;
  return (
    <div className="rail__media" aria-hidden="true" data-testid="rail-background">
      <Suspense fallback={null}>
        <DarkGradient style={FILL} />
      </Suspense>
      <span className="rail__scrim" />
    </div>
  );
}
