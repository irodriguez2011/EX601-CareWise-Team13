// FR-03 / FR-04: deadline notification shown ABOVE the dashboard.
// The message text comes from DeadlineNotification.build_message() on the backend,
// which already applies the 90-day window and the annual-then-grace rule (DASH-ADR-010).
// When the backend sends null (no active notice, or the final deadline passed) nothing renders.
export default function DeadlineNotice({ message }) {
  if (!message) return null;
  return (
    <div className="deadline-notice" role="alert" aria-live="polite">
      <span className="deadline-notice__icon" aria-hidden="true">⚠</span>
      <div>
        <strong>FSA deadline approaching</strong>
        <p className="deadline-notice__message">{message}</p>
      </div>
    </div>
  );
}
