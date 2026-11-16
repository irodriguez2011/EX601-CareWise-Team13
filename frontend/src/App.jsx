import Dashboard from './components/Dashboard';

// No login yet: the user id comes from VITE_USER_ID (dummy data, docs/dashboard_update.md).
// Optional ?as_of=YYYY-MM-DD fixes "today" for demos, e.g. ?as_of=2027-01-15 for a grace period.
export default function App() {
  const userId = import.meta.env.VITE_USER_ID ?? 'u00122344';
  const params = new URLSearchParams(window.location.search);
  const asOf = params.get('as_of') ?? undefined;
  return <Dashboard userId={userId} asOf={asOf} />;
}
