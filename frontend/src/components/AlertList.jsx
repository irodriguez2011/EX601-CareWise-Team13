import Icon from './Icon';

// Alerts as small notices (bell menu and Deadline panel).
export default function AlertList({ alerts, empty = 'No alerts right now.' }) {
  if (!alerts.length) return <p className="alert-list__empty">{empty}</p>;
  return (
    <ul className="alert-list">
      {alerts.map((a) => (
        <li key={a.key} className={`alert-list__item alert-list__item--${a.tone}`}>
          <Icon name={a.tone === 'danger' ? 'alert' : 'triangle'} className="alert-list__icon" />
          <span>
            <span className="alert-list__title">{a.title}</span>
            <span className="alert-list__body">{a.body}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
