import { ROUTES, buildHref } from '../routes';

// Wireframe sidebar. Products opens the user's first budget; its budget picker switches
// between budgets (frontend/Products_FE.md).
const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: '■', path: ROUTES.dashboard },
  { id: 'budget-setup', label: 'Budget setup', icon: '▦', path: ROUTES.budgetSetup },
  { id: 'products', label: 'Products', icon: '⚕', path: ROUTES.products },
];

export default function Sidebar({ active = 'dashboard', search = '' }) {
  return (
    <aside className="sidebar">
      <div className="sidebar__brand">CareWise</div>
      <nav aria-label="Main">
        <ul className="sidebar__nav">
          {NAV.map((item) => (
            <li key={item.id}>
              {item.path ? (
                <a href={buildHref(item.path, {}, search)}
                  className={`sidebar__link ${item.id === active ? 'active' : ''}`}
                  aria-current={item.id === active ? 'page' : undefined}>
                  <span aria-hidden="true">{item.icon}</span> {item.label}
                </a>
              ) : (
                <span className="sidebar__link disabled" aria-disabled="true" title="Not built yet">
                  <span aria-hidden="true">{item.icon}</span> {item.label}
                </span>
              )}
            </li>
          ))}
        </ul>
      </nav>
      <p className="sidebar__foot">Dummy data</p>
    </aside>
  );
}
