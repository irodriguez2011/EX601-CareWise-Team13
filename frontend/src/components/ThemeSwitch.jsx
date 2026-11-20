import { useTheme } from '../theme';
import Tabs from './Tabs';

const OPTIONS = [
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'system', label: 'Match device', icon: 'monitor' },
];

// Appearance: Light | Dark | Match device. Used in the sidebar and the settings menu.
export default function ThemeSwitch({ withText = false }) {
  const [choice, setChoice] = useTheme();
  const tabs = withText ? OPTIONS.map(({ value, label }) => ({ value, label })) : OPTIONS;
  return <Tabs label="Appearance" size="sm" tabs={tabs} value={choice} onChange={setChoice} />;
}
