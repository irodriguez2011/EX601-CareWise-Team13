import { ROUTES, buildHref } from '../routes';
import { knownUserName } from '../utils/session';
import Icon from './Icon';
import logo from '../assets/carewise-mark.png';
import logoOnDark from '../assets/carewise-mark-reverse.png';

// Wireframe sidebar. Products opens the first budget of the selected account; its budget
// picker switches between budgets (frontend/Products_FE.md). accountId is the account the
// current page shows, so moving between pages keeps the same account selected.
const MAIN = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', activeIcon: 'dashboardActive', path: ROUTES.dashboard },
];
const PLANNING = [
  { id: 'budget-setup', label: 'Budget setup', icon: 'budget', activeIcon: 'budgetActive', path: ROUTES.budgetSetup },
  { id: 'products', label: 'Products', icon: 'products', activeIcon: 'productsActive', path: ROUTES.products },
];

function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

export default function Sidebar({ active = 'dashboard', search = '', accountId = null, userId = null }) {
  const name = knownUserName(userId ?? new URLSearchParams(search).get('user_id'));
  const link = (item) => (
    <li key={item.id}>
      <a href={buildHref(item.path, accountId ? { account_id: accountId } : {}, search)}
        className={`sidebar__link ${item.id === active ? 'active' : ''}`}
        aria-current={item.id === active ? 'page' : undefined}>
        <Icon name={item.id === active && item.activeIcon ? item.activeIcon : item.icon} /> {item.label}
      </a>
    </li>
  );
  return (
    <aside className="sidebar">
      <a className="sidebar__brand" href={buildHref(ROUTES.dashboard, accountId ? { account_id: accountId } : {}, search)}>
        <img className="logo--light" src={logo} alt="" width="28" height="28" />
        <img className="logo--dark" src={logoOnDark} alt="" width="28" height="28" />
        CareWise
      </a>
      <nav aria-label="Main">
        <ul className="sidebar__nav">{MAIN.map(link)}</ul>
        <p className="sidebar__section" aria-hidden="true">Planning</p>
        <ul className="sidebar__nav">{PLANNING.map(link)}</ul>
      </nav>
      <div className="sidebar__bottom">
        <div className="sidebar__foot">
          {name && <span className="sidebar__avatar" aria-hidden="true">{initials(name)}</span>}
          <span className="sidebar__who">
            {name && <span className="sidebar__name">{name}</span>}
            <span className="sidebar__note">Dummy data</span>
          </span>
        </div>
      </div>
    </aside>
  );
}
