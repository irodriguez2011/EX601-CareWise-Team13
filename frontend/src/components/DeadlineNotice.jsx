// FR-03 / FR-04: deadline notification shown ABOVE the dashboard.
// The text comes from DeadlineNotification.build_message() on the backend, which already
// applies the 90-day window and the annual-then-grace rule (DASH-ADR-010). It is only split
// for display (DASH-ADR-017): "$1,171 will expire in 76 days" (bold) + "on Dec 31, 2026."
// In a grace period: "$600 will expire on Mar 31, 2027" (bold) + "after 80 days grace period ends."
// When the backend sends null (no active notice, or the final deadline passed) nothing renders.
export function splitNotice(message) {
  // grace period: "… on Mar 31, 2027 | after 80 days grace period ends." (or "| when the …")
  const grace = [' after ', ' when '].map((w) => message.indexOf(w)).filter((i) => i > 0);
  const cut = grace.length ? Math.min(...grace) : message.lastIndexOf(' on ');
  if (cut === -1) return [message, ''];
  return [message.slice(0, cut), message.slice(cut + 1)];
}

export default function DeadlineNotice({ message }) {
  if (!message) return null;
  const [headline, deadline] = splitNotice(message);
  return (
    <div className="deadline-notice" role="alert">
      <span aria-hidden="true">⏳</span>
      <span className="deadline-notice__text">
        <strong className="deadline-notice__headline">{headline}</strong>
        {deadline && <>{' '}<span className="deadline-notice__deadline">{deadline}</span></>}
      </span>
    </div>
  );
}
