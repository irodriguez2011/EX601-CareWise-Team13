// Real responses captured from the FastAPI backend (backend/carewise/presentation/api.py)
// on the committed JSON cache (data/*.json), user u00122344 unless noted.

export const USER_ID = 'u00122344';

export const ACCOUNTS = [
  { account_id: 'FSA001', account_number: '****4821', account_status: 'active' },
  { account_id: 'FSA002', account_number: '****7730', account_status: 'active' },
];

// GET /api/dashboard?user_id=u00122344&account_id=FSA001&as_of=2026-10-16
export const FSA001_2026 = {
  account: { account_id: 'FSA001', account_number: '****4821' },
  plan_year: 2026,
  balance: { total: 2000, spent: 829, remaining: 1171 },
  balance_type: 'spent',
  grace_balance: null,
  deadline_notice: '$1,171 will expire in 76 days on Dec 31, 2026.',
  budgets: [
    { budget_id: 'b-fsa001-dental', category: 'Dental', amount: 400, spent: 300, remaining: 100, alert_threshold: 75, threshold_reached: true, exceeded: false },
    { budget_id: 'b-fsa001-devices', category: 'Medical devices', amount: 200, spent: 100, remaining: 100, alert_threshold: 75, threshold_reached: false, exceeded: false },
    { budget_id: 'b-fsa001-firstaid', category: 'First aid', amount: 100, spent: 49, remaining: 51, alert_threshold: 75, threshold_reached: false, exceeded: false },
    { budget_id: 'b-fsa001-mental', category: 'Mental health', amount: 300, spent: 80, remaining: 220, alert_threshold: 75, threshold_reached: false, exceeded: false },
    { budget_id: 'b-fsa001-other', category: 'Other', amount: 100, spent: 30, remaining: 70, alert_threshold: 75, threshold_reached: false, exceeded: false },
    { budget_id: 'b-fsa001-rx', category: 'Prescriptions', amount: 300, spent: 120, remaining: 180, alert_threshold: 75, threshold_reached: false, exceeded: false },
    { budget_id: 'b-fsa001-vision', category: 'Vision', amount: 250, spent: 150, remaining: 100, alert_threshold: 75, threshold_reached: false, exceeded: false },
  ],
  history: [
    { year: 2025, total: 2000, spent: 1840, remaining: 160 },
    { year: 2024, total: 2000, spent: 1975, remaining: 25 },
    { year: 2023, total: 1800, spent: 1800, remaining: 0 },
  ],
  // Maria's 2026 transactions as /api/dashboard sends them (oldest first, up to as_of)
  transactions: [
    { date: '2026-01-01', amount: 100, category: 'Dental' },
    { date: '2026-03-03', amount: 200, category: 'Dental' },
    { date: '2026-03-04', amount: 150, category: 'Vision' },
    { date: '2026-03-05', amount: 120, category: 'Prescriptions' },
    { date: '2026-03-06', amount: 100, category: 'Medical devices' },
    { date: '2026-03-07', amount: 80, category: 'Mental health' },
    { date: '2026-03-08', amount: 49, category: 'First aid' },
    { date: '2026-03-09', amount: 30, category: 'Other' },
  ],
};

// Same account, year=2025, balance_type=spent (past year: no budgets, no notice)
export const FSA001_2025 = {
  ...FSA001_2026,
  plan_year: 2025,
  balance: { total: 2000, spent: 1840, remaining: 160 },
  deadline_notice: null,
  budgets: [],
};

// GET ...account_id=FSA002&as_of=2027-01-15 (grace period: deadline is the grace end)
export const FSA002_GRACE = {
  account: { account_id: 'FSA002', account_number: '****7730' },
  plan_year: 2026,
  balance: { total: 2500, spent: 1000, remaining: 1500 },
  balance_type: 'spent',
  grace_balance: null,
  deadline_notice: '$1,500 will expire on Mar 31, 2027 after 75 days grace period ends.',
  budgets: [],
  history: [{ year: 2025, total: 1500, spent: 500, remaining: 1000 }],
};

// A year still in its grace period while the new year is shown (grace_balance set)
export const WITH_GRACE_BALANCE = {
  ...FSA002_GRACE,
  grace_balance: { plan_year: 2025, total: 1500, spent: 500, remaining: 1000 },
};

// user u00456781, FSA005: overspent ($850 of $800), budget exceeded, no deadline notice;
// remaining is 0 and the over-limit notice says how far over (DASH-ADR-016)
export const FSA005_EXCEEDED = {
  account: { account_id: 'FSA005', account_number: '****3318' },
  plan_year: 2026,
  balance: { total: 800, spent: 850, remaining: 0 },
  balance_type: 'spent',
  grace_balance: null,
  deadline_notice: null,
  over_limit_notices: ['You have spent over $50 of the 2026 allowable FSA total. Please check your account.'],
  budgets: [
    { budget_id: 'b-fsa005-dental', category: 'Dental', amount: 500, spent: 850, remaining: 0, alert_threshold: 90, threshold_reached: true, exceeded: true },
  ],
  history: [],
};
