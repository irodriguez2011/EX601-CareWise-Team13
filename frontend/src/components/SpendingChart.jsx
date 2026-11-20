import { useEffect, useRef, useState } from 'react';
import { formatMoney } from '../utils/format';
import { MONTHS, dayOfYear, niceSteps, spendingSeries } from '../utils/spending';

const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];
const DEFAULT_W = 720;     // before the chart is measured (and in tests)
const MIN_W = 300;
const L = 56;              // room for the y labels
const R = 8;
const T = 32;              // room for the Today label
const B = 30;              // room for the month labels
const DEFAULT_H = 248;
const MIN_H = 220;         // the chart grows to fill a tall card, between these two
const MAX_H = 460;
const RADIUS = 4;          // rounded data end of each bar

// The chart is drawn at the size it has on screen: its text stays full size in a half-width
// card, and in a tall card (beside a long budget list) it fills the height instead of leaving
// empty space under it. The box's size comes from the layout, not from the drawing inside it.
function useSize(ref) {
  const [size, setSize] = useState({ w: DEFAULT_W, h: DEFAULT_H });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      if (w > 0 && h > 0) {
        setSize({ w: Math.max(MIN_W, w), h: Math.min(MAX_H, Math.max(MIN_H, h)) });
      }
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  return size;
}

// A bar from the baseline up to y, with only its top corners rounded.
function barPath(x, y, w, base) {
  const h = base - y;
  const r = Math.min(RADIUS, w / 2, h);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}

// The plan year month by month. Spent: a bar per month. Remaining: what is left at the end of
// each month, as a line over a soft area. Months that haven't happened yet stay empty, a dashed
// line marks today, and hovering a month shows its amount; screen readers get
// the same values as a list.
export default function SpendingChart({
  transactions, view, category, budgeted, today, year, start, showToday = true,
}) {
  const box = useRef(null);
  const { w: W, h: H } = useSize(box);
  const [active, setActive] = useState(null);
  const s = spendingSeries({ transactions, view, range: 'monthly', category, budgeted, today, start });
  const remaining = view === 'remaining';
  const max = Math.max(...s.values.map((v) => v ?? 0), remaining ? Number(start) || 1 : 1);
  const { step, top } = niceSteps(max);

  const plotW = W - L - R;
  const band = plotW / 12;
  const base = H - B;
  const y = (v) => base - ((base - T) * v) / top;
  const cx = (i) => L + band * i + band / 2;
  const barW = Math.max(8, Math.min(32, band * 0.56));
  const color = remaining ? 'var(--accent-fill)' : 'var(--primary)';
  const everyOther = band < 34;   // narrow card: label Jan, Mar, May…
  const days = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 864e5;
  const tx = L + plotW * Math.min(1, (dayOfYear(today) + 0.5) / days);

  const known = s.values.map((v, i) => [i, v]).filter(([, v]) => v != null);
  const line = known.map(([i, v], k) => `${k ? 'L' : 'M'}${cx(i)},${y(v)}`).join('');
  const area = known.length
    ? `${line}L${cx(known[known.length - 1][0])},${base}L${cx(known[0][0])},${base}Z` : '';

  const tip = active == null ? null : {
    name: `${FULL_MONTHS[active]} ${year}`,
    text: s.values[active] == null ? 'Not yet'
      : `${formatMoney(Math.round(s.values[active]))} ${remaining ? 'left' : 'spent'}`,
    left: (cx(active) / W) * 100,
    top: (y(s.values[active] ?? 0) / H) * 100,
  };

  return (
    <div className="spending-chart" ref={box} onMouseLeave={() => setActive(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`${remaining ? 'Money left' : 'Spending'} by month in ${year}`}>
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={`y${k}`}>
            <line className={k === 0 ? 'spending-chart__base' : 'spending-chart__grid'}
              x1={L} x2={W - R} y1={y(step * k)} y2={y(step * k)} />
            <text className="spending-chart__tick" x={L - 12} y={y(step * k) + 4} textAnchor="end">
              {formatMoney(step * k)}
            </text>
          </g>
        ))}

        {remaining && known.length > 0 && (
          <g aria-hidden="true">
            <path d={area} fill="var(--accent-fill)" fillOpacity={0.12} />
            <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
          </g>
        )}

        {s.values.map((v, i) => {
          const dim = active != null && active !== i;
          return (
            <g key={i} data-testid={`period-${i}`} data-value={v ?? ''} opacity={dim ? 0.4 : 1}>
              <title>{`${FULL_MONTHS[i]}: ${v == null ? 'not yet' : `${formatMoney(Math.round(v))} ${remaining ? 'left' : 'spent'}`}`}</title>
              {v != null && !remaining && v > 0 && (
                <path d={barPath(cx(i) - barW / 2, Math.min(y(v), base - 2), barW, base)} fill={color} />
              )}
              {v != null && !remaining && v <= 0 && (
                <rect x={cx(i) - barW / 2} y={base - 2} width={barW} height={2} rx={1} fill="var(--track)" />
              )}
              {v != null && remaining && (
                <circle cx={cx(i)} cy={y(v)} r={active === i ? 5 : 4} fill={color}
                  stroke="var(--surface)" strokeWidth={2} />
              )}
              <text className={`spending-chart__tick${v == null ? ' is-future' : ''}`} x={cx(i)} y={H - 8}
                textAnchor="middle">{everyOther && i % 2 ? '' : MONTHS[i]}</text>
              <rect className="spending-chart__hit" x={L + band * i} y={T} width={band} height={base - T}
                data-testid={`hit-${i}`} onMouseEnter={() => setActive(i)} />
            </g>
          );
        })}

        {showToday && (
          <g data-testid="today-marker" pointerEvents="none">
            <line x1={tx} x2={tx} y1={T - 6} y2={base} stroke="var(--ink-subtle)" strokeDasharray="3 3" />
            <rect x={Math.min(W - 54, Math.max(L, tx - 26))} y={4} width={52} height={20} rx={10}
              fill="var(--surface-sunken)" stroke="var(--line)" />
            <text className="spending-chart__today" x={Math.min(W - 54, Math.max(L, tx - 26)) + 26} y={18}
              textAnchor="middle">Today</text>
          </g>
        )}
      </svg>
      {tip && (
        <div className="spending-chart__tip" aria-hidden="true"
          style={{ left: `${tip.left}%`, top: `${tip.top}%` }}>
          <span>{tip.name}</span>
          <strong>{tip.text}</strong>
        </div>
      )}
      <ul className="cw-sr" aria-label={`${remaining ? 'Money left' : 'Spending'} by month`}>
        {s.values.map((v, i) => (
          <li key={i}>{`${FULL_MONTHS[i]}: ${v == null ? 'not yet' : `${formatMoney(Math.round(v))} ${remaining ? 'left' : 'spent'}`}`}</li>
        ))}
      </ul>
    </div>
  );
}
