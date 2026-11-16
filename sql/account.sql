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
--   u00563201  Alex Rivera   FSA007 new 2027 plan year active while the 2026 year is still
--                            in its grace period (on 2027-01-10: $600 of 2026 left);
--                            history 2023-2025
--   u00634718  Priya Shah    FSA008 2027 active, 2026 ended with NO grace period (no notice
--                            on 2027-01-10); history 2024-2026
--   u00847265  Daniel Okafor FSA009 only 2026, in its grace period, no 2027 plan year and
--                            no history (on 2027-01-10: $1,100 of 2026 left)

INSERT INTO users (user_id, name, username, email) VALUES
 ('u00122344',  'Maria Santos', 'maria',  'maria@example.com'),
 ('u98765252', 'Jordan Lee',   'jordan', 'jordan@example.com'),
 ('u00456781',  'Linda Chen',   'linda',  'linda@example.com'),
 ('u00789120',    'Sam Nguyen',   'sam',    'sam@example.com'),
 ('u00563201',  'Alex Rivera',  'alex',   'alex@example.com'),
 ('u00634718',  'Priya Shah',   'priya',  'priya@example.com'),
 ('u00847265',  'Daniel Okafor','daniel', 'daniel@example.com');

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
 ('FSA006', '****5504', 'u00456781',  'closed'),
 ('FSA007', '****6127', 'u00563201',  'active'),
 ('FSA008', '****2290', 'u00634718',  'active'),
 ('FSA009', '****8853', 'u00847265',  'active');

INSERT INTO plan_years (plan_year_id, account_id, year, total_amount, start_date, end_date) VALUES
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
 ('FSA006-2022', 'FSA006', 2022,  600, '2022-01-01', '2022-12-31'),
 ('FSA007-2023', 'FSA007', 2023, 1500, '2023-01-01', '2023-12-31'),
 ('FSA007-2024', 'FSA007', 2024, 1800, '2024-01-01', '2024-12-31'),
 ('FSA007-2025', 'FSA007', 2025, 2000, '2025-01-01', '2025-12-31'),
 ('FSA007-2026', 'FSA007', 2026, 2000, '2026-01-01', '2026-12-31'),
 ('FSA007-2027', 'FSA007', 2027, 2500, '2027-01-01', '2027-12-31'),
 ('FSA008-2024', 'FSA008', 2024, 1500, '2024-01-01', '2024-12-31'),
 ('FSA008-2025', 'FSA008', 2025, 1800, '2025-01-01', '2025-12-31'),
 ('FSA008-2026', 'FSA008', 2026, 2000, '2026-01-01', '2026-12-31'),
 ('FSA008-2027', 'FSA008', 2027, 2200, '2027-01-01', '2027-12-31'),
 ('FSA009-2026', 'FSA009', 2026, 1800, '2026-01-01', '2026-12-31');

-- approved 90-day grace period (2027-01-01 .. 2027-03-31 = 90 days inclusive)
INSERT INTO grace_periods (grace_period_id, plan_year_id, start_date, end_date) VALUES
 ('g-fsa002-2026', 'FSA002-2026', '2027-01-01', '2027-03-31'),
 ('g-fsa007-2026', 'FSA007-2026', '2027-01-01', '2027-03-31'),
 ('g-fsa009-2026', 'FSA009-2026', '2027-01-01', '2027-03-31');

INSERT INTO category_budgets
 (budget_id, plan_year_id, category_id, budget_amount, alert_threshold, start_date, end_date) VALUES
 ('b-fsa001-dental',  'FSA001-2026', 'c-dental',   400, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-vision',  'FSA001-2026', 'c-vision',   250, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-rx',      'FSA001-2026', 'c-rx',       300, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-devices', 'FSA001-2026', 'c-devices',  200, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-mental',  'FSA001-2026', 'c-mental',   300, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-firstaid','FSA001-2026', 'c-firstaid', 100, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-other',   'FSA001-2026', 'c-other',    100, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa005-dental',  'FSA005-2026', 'c-dental',   500, 90, '2026-01-01', '2026-12-31'),
 -- FSA007 2027 (current): vision at 75% (alert)
 ('b-fsa007-dental',  'FSA007-2027', 'c-dental',   400, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa007-vision',  'FSA007-2027', 'c-vision',   200, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa007-rx',      'FSA007-2027', 'c-rx',       300, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa007-mental',  'FSA007-2027', 'c-mental',   300, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa007-firstaid','FSA007-2027', 'c-firstaid', 100, 75, '2027-01-01', '2027-12-31'),
 -- FSA008 2027 (current): vision exceeded
 ('b-fsa008-dental',  'FSA008-2027', 'c-dental',   500, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa008-vision',  'FSA008-2027', 'c-vision',   200, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa008-rx',      'FSA008-2027', 'c-rx',       300, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa008-devices', 'FSA008-2027', 'c-devices',  250, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa008-firstaid','FSA008-2027', 'c-firstaid', 100, 75, '2027-01-01', '2027-12-31'),
 -- FSA009 2026 (shown during its grace period): mental health at 80% (alert)
 ('b-fsa009-dental',  'FSA009-2026', 'c-dental',   400, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa009-rx',      'FSA009-2026', 'c-rx',       200, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa009-mental',  'FSA009-2026', 'c-mental',   300, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa009-devices', 'FSA009-2026', 'c-devices',  150, 75, '2026-01-01', '2026-12-31'),
 -- history years of FSA007 and FSA008: category breakdown (totals unchanged)
 ('b-fsa007-2023-dental', 'FSA007-2023', 'c-dental',    500, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa007-2023-vision', 'FSA007-2023', 'c-vision',    350, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa007-2023-rx', 'FSA007-2023', 'c-rx',        300, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa007-2023-mental', 'FSA007-2023', 'c-mental',    300, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa007-2024-dental', 'FSA007-2024', 'c-dental',    600, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa007-2024-vision', 'FSA007-2024', 'c-vision',    400, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa007-2024-rx', 'FSA007-2024', 'c-rx',        400, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa007-2024-devices', 'FSA007-2024', 'c-devices',   200, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa007-2024-firstaid', 'FSA007-2024', 'c-firstaid',  150, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa007-2025-dental', 'FSA007-2025', 'c-dental',    650, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa007-2025-vision', 'FSA007-2025', 'c-vision',    450, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa007-2025-rx', 'FSA007-2025', 'c-rx',        400, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa007-2025-mental', 'FSA007-2025', 'c-mental',    300, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa007-2025-other', 'FSA007-2025', 'c-other',     150, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa007-2026-dental', 'FSA007-2026', 'c-dental',    600, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa007-2026-vision', 'FSA007-2026', 'c-vision',    400, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa007-2026-rx', 'FSA007-2026', 'c-rx',        400, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa007-2026-mental', 'FSA007-2026', 'c-mental',    300, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa007-2026-firstaid', 'FSA007-2026', 'c-firstaid',  200, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa008-2024-rx', 'FSA008-2024', 'c-rx',        500, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa008-2024-dental', 'FSA008-2024', 'c-dental',    500, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa008-2024-vision', 'FSA008-2024', 'c-vision',    300, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa008-2024-firstaid', 'FSA008-2024', 'c-firstaid',  200, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa008-2025-dental', 'FSA008-2025', 'c-dental',    700, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa008-2025-rx', 'FSA008-2025', 'c-rx',        500, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa008-2025-vision', 'FSA008-2025', 'c-vision',    400, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa008-2025-devices', 'FSA008-2025', 'c-devices',   200, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa008-2026-vision', 'FSA008-2026', 'c-vision',    400, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa008-2026-dental', 'FSA008-2026', 'c-dental',    700, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa008-2026-rx', 'FSA008-2026', 'c-rx',        500, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa008-2026-mental', 'FSA008-2026', 'c-mental',    400, 75, '2026-01-01', '2026-12-31');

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
 ('T021', 'FSA006', 'c-other',    100, '2022-07-01', '2022 spending'),
 -- FSA007: 2026 spent 1400 -> 600 left in its grace period; 2027 (current) spent 150
 ('T022', 'FSA007', 'c-dental',    500, '2026-02-15', '2026 dental work'),
 ('T053', 'FSA007', 'c-vision',    300, '2026-04-15', '2026 eye care'),
 ('T054', 'FSA007', 'c-rx',        250, '2026-06-15', '2026 prescriptions'),
 ('T055', 'FSA007', 'c-mental',    200, '2026-08-15', '2026 therapy'),
 ('T056', 'FSA007', 'c-firstaid',  150, '2026-10-15', '2026 first aid supplies'),
 ('T023', 'FSA007', 'c-vision',   150, '2027-01-05', '2027 spending'),
 -- FSA007 history: 2023 spent 1200, 2024 spent 1650, 2025 spent 1900
 ('T024', 'FSA007', 'c-dental',    450, '2023-02-15', '2023 dental work'),
 ('T042', 'FSA007', 'c-vision',    300, '2023-04-15', '2023 eye care'),
 ('T043', 'FSA007', 'c-rx',        250, '2023-06-15', '2023 prescriptions'),
 ('T044', 'FSA007', 'c-mental',    200, '2023-08-15', '2023 therapy'),
 ('T025', 'FSA007', 'c-dental',    600, '2024-02-15', '2024 dental work'),
 ('T045', 'FSA007', 'c-vision',    380, '2024-04-15', '2024 eye care'),
 ('T046', 'FSA007', 'c-rx',        320, '2024-06-15', '2024 prescriptions'),
 ('T047', 'FSA007', 'c-devices',   200, '2024-08-15', '2024 medical device'),
 ('T048', 'FSA007', 'c-firstaid',  150, '2024-10-15', '2024 first aid supplies'),
 ('T026', 'FSA007', 'c-dental',    700, '2025-02-15', '2025 dental work'),
 ('T049', 'FSA007', 'c-vision',    420, '2025-04-15', '2025 eye care'),
 ('T050', 'FSA007', 'c-rx',        380, '2025-06-15', '2025 prescriptions'),
 ('T051', 'FSA007', 'c-mental',    250, '2025-08-15', '2025 therapy'),
 ('T052', 'FSA007', 'c-other',     150, '2025-10-15', '2025 other'),
 -- FSA008: 2024 spent 1400, 2025 spent 1750, 2026 spent 1600 (400 lost, no grace), 2027 spent 90 + T036-T038
 ('T027', 'FSA008', 'c-rx',        500, '2024-02-15', '2024 prescriptions'),
 ('T057', 'FSA008', 'c-dental',    450, '2024-04-15', '2024 dental work'),
 ('T058', 'FSA008', 'c-vision',    300, '2024-06-15', '2024 eye care'),
 ('T059', 'FSA008', 'c-firstaid',  150, '2024-08-15', '2024 first aid supplies'),
 ('T028', 'FSA008', 'c-dental',    650, '2025-02-15', '2025 dental work'),
 ('T060', 'FSA008', 'c-rx',        500, '2025-04-15', '2025 prescriptions'),
 ('T061', 'FSA008', 'c-vision',    350, '2025-06-15', '2025 eye care'),
 ('T062', 'FSA008', 'c-devices',   250, '2025-08-15', '2025 medical device'),
 ('T029', 'FSA008', 'c-vision',    400, '2026-02-15', '2026 eye care'),
 ('T063', 'FSA008', 'c-dental',    550, '2026-04-15', '2026 dental work'),
 ('T064', 'FSA008', 'c-rx',        350, '2026-06-15', '2026 prescriptions'),
 ('T065', 'FSA008', 'c-mental',    300, '2026-08-15', '2026 therapy'),
 ('T030', 'FSA008', 'c-firstaid',  90, '2027-01-08', '2027 spending'),
 -- FSA009: 2026 spent 700 (T031, T039-T041) -> 1100 left in its grace period
 ('T031', 'FSA009', 'c-mental',   240, '2026-07-15', 'therapy sessions'),
 -- FSA007 2027 (current): 490 spent with T023, all on or before 2027-01-10
 ('T032', 'FSA007', 'c-dental',   180, '2027-01-04', 'dental cleaning'),
 ('T033', 'FSA007', 'c-rx',        45, '2027-01-07', 'prescription'),
 ('T034', 'FSA007', 'c-firstaid',  25, '2027-01-08', 'bandages'),
 ('T035', 'FSA007', 'c-mental',    90, '2027-01-09', 'therapy session'),
 -- FSA008 2027 (current): 635 spent with T030
 ('T036', 'FSA008', 'c-dental',   260, '2027-01-03', 'dental filling'),
 ('T037', 'FSA008', 'c-rx',        75, '2027-01-06', 'prescription'),
 ('T038', 'FSA008', 'c-vision',   210, '2027-01-09', 'contact lenses'),
 -- FSA009 2026, rest of the 700
 ('T039', 'FSA009', 'c-dental',   260, '2026-03-12', 'dental crown'),
 ('T040', 'FSA009', 'c-rx',       120, '2026-05-20', 'prescription'),
 ('T041', 'FSA009', 'c-devices',   80, '2026-10-02', 'heating pad');
-- FSA004 has no transactions (new account).
