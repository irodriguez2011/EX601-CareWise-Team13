// Wireframe sidebar. Budget setup and Products are other slices (not built yet),
// so they are shown but disabled.
const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: '■', enabled: true },
  { id: 'budget-setup', label: 'Budget setup', icon: '▦', enabled: false },
  { id: 'products', label: 'Products', icon: '⚕', enabled: false },
];

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar__brand">CareWise</div>
      <nav aria-label="Main">
        <ul className="sidebar__nav">
          {NAV.map((item) => (
            <li key={item.id}>
              {item.enabled ? (
                <a href="/" className="sidebar__link active" aria-current="page">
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
