import Icon from './Icon';
import Popover from './Popover';
import ThemeSwitch from './ThemeSwitch';
import { useTheme } from '../theme';

// The bar across the top of every page: where you are on the left, page tools on the right.
// Settings (appearance: Light / Dark / Match device) is always there; a page adds its own tools before it as children and
// its own settings as `settings`.
export default function TopBar({ icon, title, children, settings = null }) {
  useTheme();   // keeps "Match device" following the device's light/dark setting on every page
  return (
    <header className="topbar">
      <p className="topbar__where">
        <span className="topbar__icon" aria-hidden="true"><Icon name={icon} /></span>
        <span className="topbar__title">{title}</span>
      </p>
      <div className="topbar__actions">
        {children}
        <Popover icon="settings" label="Settings" title="Settings">
          <p className="popover__label">Appearance</p>
          <ThemeSwitch withText />
          {settings}
        </Popover>
      </div>
    </header>
  );
}
