import { formatMoney } from './format';

/**
 * The alerts for the shown plan year, built only from the API's flags (DASH-ADR-002: the
 * dashboard stores nothing): spending above the FSA total, budgets over their amount, and
 * budgets past their alert threshold. Used by the bell and the Deadline panel.
 */
export function buildAlerts(data) {
  if (!data) return [];
  const alerts = (data.over_limit_notices ?? []).map((message, i) => ({
    key: `limit-${i}`, tone: 'danger', title: 'Over your FSA total', body: message,
  }));
  [...(data.budgets ?? [])].sort((a, b) => b.spent - a.spent).forEach((b) => {
    const spent = `${formatMoney(b.spent)} of ${formatMoney(b.amount)} spent`;
    if (b.exceeded) {
      const over = Number(b.over_by) > 0 ? ` · ${formatMoney(b.over_by)} over` : '';
      alerts.push({ key: b.budget_id, tone: 'danger', title: `${b.category} is over budget`, body: spent + over });
    } else if (b.threshold_reached) {
      alerts.push({ key: b.budget_id, tone: 'warning', title: `${b.category} hit its ${b.alert_threshold}% alert`, body: spent });
    }
  });
  return alerts;
}
