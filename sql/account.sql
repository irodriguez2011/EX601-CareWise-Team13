-- Dummy data for the dashboard slice (no real FSA/bank data; Checkpoint 1 §1.3).
--
-- Test users and the accounts each can select (user ids are "u" + 8 digits):
--   u00122344  Maria Santos  FSA001 standard: 5 plan years, deadline in 76 days (on 2026-10-16)
--                            FSA002 active 90-day grace period (on 2027-01-15)
--   u98765252  Jordan Lee    FSA003 balance fully spent (remaining = 0)
--                            FSA004 new account: one plan year, no spending
--   u00456781  Linda Chen    FSA005 overspent, one budget exceeded
--                            FSA006 closed, stale: only a 2022 plan year
--   u00789120  Sam Nguyen    no accounts

INSERT INTO users (user_id, name, username, email) VALUES
 ('u00122344',  'Maria Santos', 'maria',  'maria@example.com'),
 ('u98765252', 'Jordan Lee',   'jordan', 'jordan@example.com'),
 ('u00456781',  'Linda Chen',   'linda',  'linda@example.com'),
 ('u00789120',    'Sam Nguyen',   'sam',    'sam@example.com');

INSERT INTO spending_categories (category_id, category_name) VALUES
 ('c-dental',  'Dental'),
 ('c-vision',  'Vision'),
 ('c-rx',      'Prescriptions'),
 ('c-devices', 'Medical devices'),
 ('c-mental',  'Mental health'),
 ('c-firstaid','First aid'),
 ('c-other',   'Other');

INSERT INTO fsa_accounts (account_id, account_number, user_id, account_status) VALUES
 ('FSA001', '****4821', 'u00122344',  'active'),
 ('FSA002', '****7730', 'u00122344',  'active'),
 ('FSA003', '****1156', 'u98765252', 'active'),
 ('FSA004', '****9042', 'u98765252', 'active'),
 ('FSA005', '****3318', 'u00456781',  'active'),
 ('FSA006', '****5504', 'u00456781',  'closed');

INSERT INTO plan_years (plan_year_id, account_id, year_number, total_amount, start_date, end_date) VALUES
 ('FSA001-2022', 'FSA001', 2022, 1500, '2022-01-01', '2022-12-31'),
 ('FSA001-2023', 'FSA001', 2023, 1800, '2023-01-01', '2023-12-31'),
 ('FSA001-2024', 'FSA001', 2024, 2000, '2024-01-01', '2024-12-31'),
 ('FSA001-2025', 'FSA001', 2025, 2000, '2025-01-01', '2025-12-31'),
 ('FSA001-2026', 'FSA001', 2026, 2000, '2026-01-01', '2026-12-31'),
 ('FSA002-2025', 'FSA002', 2025, 1500, '2025-01-01', '2025-12-31'),
 ('FSA002-2026', 'FSA002', 2026, 2500, '2026-01-01', '2026-12-31'),
 ('FSA003-2025', 'FSA003', 2025, 1200, '2025-01-01', '2025-12-31'),
 ('FSA003-2026', 'FSA003', 2026, 1000, '2026-01-01', '2026-12-31'),
 ('FSA004-2026', 'FSA004', 2026,  500, '2026-01-01', '2026-12-31'),
 ('FSA005-2026', 'FSA005', 2026,  800, '2026-01-01', '2026-12-31'),
 ('FSA006-2022', 'FSA006', 2022,  600, '2022-01-01', '2022-12-31');

-- approved 90-day grace period (2027-01-01 .. 2027-03-31 = 90 days inclusive)
INSERT INTO grace_periods (grace_period_id, plan_year_id, start_date, end_date) VALUES
 ('g-fsa002-2026', 'FSA002-2026', '2027-01-01', '2027-03-31');

INSERT INTO category_budgets
 (budget_id, plan_year_id, category_id, budget_amount, alert_threshold, start_date, end_date) VALUES
 ('b-fsa001-dental',  'FSA001-2026', 'c-dental',   400, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-vision',  'FSA001-2026', 'c-vision',   250, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-rx',      'FSA001-2026', 'c-rx',       300, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-devices', 'FSA001-2026', 'c-devices',  200, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-mental',  'FSA001-2026', 'c-mental',   300, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-firstaid','FSA001-2026', 'c-firstaid', 100, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-other',   'FSA001-2026', 'c-other',    100, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa005-dental',  'FSA005-2026', 'c-dental',   500, 90, '2026-01-01', '2026-12-31');

INSERT INTO transactions
 (transaction_id, account_id, category_id, amount, transaction_date, description) VALUES
 -- FSA001 2026: 829.00 spent (dashboard wireframe: $1,171 left of $2,000).
 -- The first one sits exactly on the plan-year start date (inclusive boundary).
 ('T001', 'FSA001', 'c-dental',   100, '2026-01-01', 'dental cleaning'),
 ('T002', 'FSA001', 'c-dental',   200, '2026-03-03', 'dental filling'),
 ('T003', 'FSA001', 'c-vision',   150, '2026-03-04', 'glasses'),
 ('T004', 'FSA001', 'c-rx',       120, '2026-03-05', 'prescription'),
 ('T005', 'FSA001', 'c-devices',  100, '2026-03-06', 'blood pressure monitor'),
 ('T006', 'FSA001', 'c-mental',    80, '2026-03-07', 'therapy session'),
 ('T007', 'FSA001', 'c-firstaid',  49, '2026-03-08', 'first aid kit'),
 ('T008', 'FSA001', 'c-other',     30, '2026-03-09', 'other'),
 -- earlier years of FSA001
 ('T009', 'FSA001', 'c-dental',    25, '2025-12-31', 'last day of 2025'),
 ('T010', 'FSA001', 'c-dental',  1815, '2025-06-15', '2025 spending'),
 ('T011', 'FSA001', 'c-dental',  1975, '2024-06-15', '2024 spending'),
 ('T012', 'FSA001', 'c-dental',  1800, '2023-06-15', '2023 spending'),
 ('T013', 'FSA001', 'c-dental',  1000, '2022-06-15', '2022 spending'),
 -- after 2026: must never count toward 2026
 ('T014', 'FSA001', 'c-other',     35, '2027-01-01', 'first day of 2027'),
 -- FSA002: 2025 spent 500, 2026 spent 1000 -> 1500 left during grace
 ('T015', 'FSA002', 'c-rx',       500, '2025-05-01', '2025 spending'),
 ('T016', 'FSA002', 'c-rx',      1000, '2026-05-01', '2026 spending'),
 -- FSA003: spent exactly the whole 2026 total; 2025 spent 600
 ('T017', 'FSA003', 'c-vision',   600, '2025-04-01', '2025 spending'),
 ('T018', 'FSA003', 'c-vision',   400, '2026-02-01', '2026 spending'),
 ('T019', 'FSA003', 'c-vision',   600, '2026-09-30', '2026 spending'),
 -- FSA005: overspent (850 > 800)
 ('T020', 'FSA005', 'c-dental',   850, '2026-03-03', 'dental work'),
 -- FSA006: 2022 only
 ('T021', 'FSA006', 'c-other',    100, '2022-07-01', '2022 spending');
-- FSA004 has no transactions (new account).
