import BudgetSetupPage from './components/BudgetSetupPage';
import Dashboard from './components/Dashboard';
import ProductsPage from './components/products/ProductsPage';
import { ROUTES } from './routes';

// No login yet. The user comes from ?user_id=... (for testing each dummy person),
// otherwise from VITE_USER_ID. ?as_of=YYYY-MM-DD fixes "today" on the backend for demos.
export default function App({ location = window.location }) {
  const params = new URLSearchParams(location.search);
  const userId = params.get('user_id') ?? import.meta.env.VITE_USER_ID ?? 'u00122344';
  const asOf = params.get('as_of') ?? undefined;
  if (location.pathname === ROUTES.budgetSetup) {
    return <BudgetSetupPage userId={userId} asOf={asOf} search={location.search} />;
  }
  if (location.pathname === ROUTES.products) {
    return <ProductsPage userId={userId} asOf={asOf} search={location.search} />;
  }
  return <Dashboard userId={userId} asOf={asOf} search={location.search} />;
}
