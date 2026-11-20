import { useRef } from 'react';
import { colorFor, formatMoney, iconFor } from '../utils/format';
import { daysBetween, formatDate } from '../utils/dates';
import AlertList from './AlertList';
import Icon from './Icon';
import RailBackground from './RailBackground';

export const RAIL_MIN = 280;
export const RAIL_MAX = 520;
const clamp = (w) => Math.round(Math.min(RAIL_MAX, Math.max(RAIL_MIN, w)));

// Right-hand panel of the dashboard: days left in the plan year and what expires, up to
// three suggested next steps (budgets with money left -> their Products page), and alerts.
// A past plan year only says when it ended. Every figure comes from /api/dashboard.
// The panel can be closed (×) and resized: drag its left edge, or focus the edge and use
// the arrow keys. The Dashboard keeps the width and open/closed state for next time.
export default function DeadlineRail({
  data, isCurrentYear, today, alerts, productsHref, setupHref, width = 320, onResize, onClose,
}) {
  const drag = useRef(null);
  if (!data?.balance || !data.plan_dates) return null;

  const startDrag = (e) => {
    drag.current = { x: e.clientX, width };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const moveDrag = (e) => {
    if (!drag.current) return;
    onResize?.(clamp(drag.current.width + (drag.current.x - e.clientX)));   // drag left = wider
  };
  const endDrag = () => { drag.current = null; };
  const keyResize = (e) => {
    const step = e.shiftKey ? 48 : 16;
    const next = { ArrowLeft: width + step, ArrowRight: width - step, Home: RAIL_MAX, End: RAIL_MIN }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onResize?.(clamp(next));
  };
  const { end } = data.plan_dates;
  const days = daysBetween(today, end);
  const open = isCurrentYear && days >= 0;
  const steps = open
    ? [...(data.budgets ?? [])].filter((b) => b.remaining > 0)
      .sort((a, b) => b.remaining - a.remaining).slice(0, 3)
    : [];

  return (
    <aside className="rail" aria-label="Deadline" style={{ '--rail-width': `${width}px` }}>
      <div className="rail__resize" role="separator" aria-orientation="vertical" tabIndex={0}
        aria-label="Resize deadline panel" aria-valuemin={RAIL_MIN} aria-valuemax={RAIL_MAX}
        aria-valuenow={width} onPointerDown={startDrag} onPointerMove={moveDrag}
        onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={keyResize} />
      <div className="rail__head">
        <h2 className="rail__title">Deadline</h2>
        {onClose && (
          <button type="button" className="cw-iconbtn cw-iconbtn--sm" onClick={onClose}
            aria-label="Close deadline panel" title="Close deadline panel">
            <Icon name="x" />
          </button>
        )}
      </div>
      <div className="rail__countdown rail__hero">
        <RailBackground />
        <span className={`cw-tile ${open ? '' : 'cw-tile--neutral'}`} aria-hidden="true">
          <Icon name={open ? 'deadline' : 'calendar'} />
        </span>
        {open ? (
          <>
            <p className="rail__big" data-testid="days-left"><em>{days} {days === 1 ? 'day' : 'days'}</em> left</p>
            <p className="rail__text">
              Your plan year ends {formatDate(end)}.{' '}
              {data.balance.remaining > 0
                ? <><strong>{formatMoney(data.balance.remaining)}</strong> expires if you don&apos;t use it.</>
                : <>You&apos;ve used all of your {formatMoney(data.balance.total)}.</>}
            </p>
          </>
        ) : (
          <>
            <p className="rail__big" data-testid="days-left">{data.plan_year} ended</p>
            <p className="rail__text">This plan year ended {formatDate(end)}. Its budgets are read-only.</p>
          </>
        )}
      </div>

      {open && (
        <div className="rail__group">
          <p className="rail__label">Suggested next steps</p>
          {steps.map((b) => (
            <a key={b.budget_id} className="rail__step" href={productsHref(b)}>
              <span className="budgets__icon" style={{ color: colorFor(b.category) }} aria-hidden="true">
                <Icon name={iconFor(b.category)} />
              </span>
              <span className="rail__step-text">
                <span className="rail__step-title">Plan {b.category.toLowerCase()} purchases</span>
                <span className="rail__step-sub">{formatMoney(b.remaining)} left in {b.category}</span>
              </span>
              <Icon name="chevron" className="rail__chev" />
            </a>
          ))}
          {setupHref && steps.length < 3 && (
            <a className="rail__step" href={setupHref}>
              <span className="budgets__icon" style={{ color: 'var(--accent)' }} aria-hidden="true"><Icon name="plus" /></span>
              <span className="rail__step-text">
                <span className="rail__step-title">Set up a budget</span>
                <span className="rail__step-sub">Get an alert before a category runs out</span>
              </span>
              <Icon name="chevron" className="rail__chev" />
            </a>
          )}
        </div>
      )}

      <div className="rail__group">
        <p className="rail__label">Alerts</p>
        <AlertList alerts={alerts} />
      </div>
    </aside>
  );
}
