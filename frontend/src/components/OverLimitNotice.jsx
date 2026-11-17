// Gap G1 (DASH-ADR-016): spending above the plan-year total. The text comes from the
// backend (over_limit_message) and is shown right BELOW the deadline / grace notice.
// Remaining itself never goes below $0; this message says how far over it went.
export default function OverLimitNotice({ messages }) {
  if (!messages || messages.length === 0) return null;
  return (
    <>
      {messages.map((message) => (
        <div key={message} className="over-limit-notice" role="alert">
          <span aria-hidden="true">⚠</span>
          <span>{message}</span>
        </div>
      ))}
    </>
  );
}
