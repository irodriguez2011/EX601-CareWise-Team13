import Icon from './Icon';

// Segmented tabs (sunken track, raised selected tab). An icon tab shows only its icon and
// keeps its label as the accessible name and tooltip.
export default function Tabs({ label, tabs, value, onChange, size }) {
  return (
    <div className={`tabs ${size === 'sm' ? 'tabs--sm' : ''}`} role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={t.value === value}
          aria-label={t.icon ? t.label : undefined} title={t.icon ? t.label : undefined}
          className={`tab ${t.icon ? 'tab--icon' : ''} ${t.value === value ? 'active' : ''}`}
          onClick={() => onChange(t.value)}>
          {t.icon ? <Icon name={t.icon} /> : t.label}
        </button>
      ))}
    </div>
  );
}
