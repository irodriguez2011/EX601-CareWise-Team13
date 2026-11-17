-- Dummy data for the CareWise demo (no real FSA/bank data; Checkpoint 1 §1.3).
-- Same data as data/accounts.json and data/transactions.json.
--
-- Four personas, one FSA account each (user ids are "u" + 8 digits):
--   u00122344  Maria Santos  FSA001 regular 2026 account; history 2023-2025
--                            (on 2026-10-16: $1,171 will expire in 76 days, 3 budgets: Dental, Vision, Rx)
--   u00563201  Alex Rivera   FSA007 2027 current while the 2026 year is still in its grace
--                            period (on 2027-01-10: $600 of 2026 left); history 2023-2025
--   u00456781  Linda Chen    FSA005 overspent 2026 ($1,000 of $800): $0 remaining, the
--                            over-limit notice ($200), Dental budget exceeded; history 2023-2025
--   u00847265  John Doe      FSA009 joined in 2026: only a 2026 plan year, no history

INSERT INTO users (user_id, name, username, email) VALUES
 ('u00122344', 'Maria Santos', 'maria', 'maria@example.com'),
 ('u00456781', 'Linda Chen', 'linda', 'linda@example.com'),
 ('u00563201', 'Alex Rivera', 'alex', 'alex@example.com'),
 ('u00847265', 'John Doe', 'johndoe', 'john.doe@example.com');

INSERT INTO spending_categories (category_id, category_name) VALUES
 ('c-dental', 'Dental'),
 ('c-vision', 'Vision'),
 ('c-rx', 'Prescriptions'),
 ('c-devices', 'Medical devices'),
 ('c-mental', 'Mental health'),
 ('c-firstaid', 'First aid'),
 ('c-other', 'Other');

INSERT INTO fsa_accounts (account_id, account_number, user_id, account_status) VALUES
 ('FSA001', '****4821', 'u00122344', 'active'),
 ('FSA005', '****3318', 'u00456781', 'active'),
 ('FSA007', '****6127', 'u00563201', 'active'),
 ('FSA009', '****8853', 'u00847265', 'active');

INSERT INTO plan_years (plan_year_id, account_id, year, total_amount, start_date, end_date) VALUES
 ('FSA001-2023', 'FSA001', 2023, 1800, '2023-01-01', '2023-12-31'),
 ('FSA001-2024', 'FSA001', 2024, 2000, '2024-01-01', '2024-12-31'),
 ('FSA001-2025', 'FSA001', 2025, 2000, '2025-01-01', '2025-12-31'),
 ('FSA001-2026', 'FSA001', 2026, 2000, '2026-01-01', '2026-12-31'),
 ('FSA005-2023', 'FSA005', 2023, 1200, '2023-01-01', '2023-12-31'),
 ('FSA005-2024', 'FSA005', 2024, 1500, '2024-01-01', '2024-12-31'),
 ('FSA005-2025', 'FSA005', 2025, 1500, '2025-01-01', '2025-12-31'),
 ('FSA005-2026', 'FSA005', 2026, 800, '2026-01-01', '2026-12-31'),
 ('FSA007-2023', 'FSA007', 2023, 1500, '2023-01-01', '2023-12-31'),
 ('FSA007-2024', 'FSA007', 2024, 1800, '2024-01-01', '2024-12-31'),
 ('FSA007-2025', 'FSA007', 2025, 2000, '2025-01-01', '2025-12-31'),
 ('FSA007-2026', 'FSA007', 2026, 2000, '2026-01-01', '2026-12-31'),
 ('FSA007-2027', 'FSA007', 2027, 2500, '2027-01-01', '2027-12-31'),
 ('FSA009-2026', 'FSA009', 2026, 1800, '2026-01-01', '2026-12-31');

-- approved 90-day grace period (2027-01-01 .. 2027-03-31 = 90 days inclusive)
INSERT INTO grace_periods (grace_period_id, plan_year_id, start_date, end_date) VALUES
 ('g-fsa007-2026', 'FSA007-2026', '2027-01-01', '2027-03-31');

INSERT INTO category_budgets
 (budget_id, plan_year_id, category_id, budget_amount, alert_threshold, start_date, end_date) VALUES
 ('b-fsa001-2023-dental', 'FSA001-2023', 'c-dental', 700, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa001-2023-vision', 'FSA001-2023', 'c-vision', 400, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa001-2023-rx', 'FSA001-2023', 'c-rx', 450, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa001-2023-mental', 'FSA001-2023', 'c-mental', 250, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa001-2024-dental', 'FSA001-2024', 'c-dental', 800, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa001-2024-vision', 'FSA001-2024', 'c-vision', 400, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa001-2024-rx', 'FSA001-2024', 'c-rx', 450, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa001-2024-devices', 'FSA001-2024', 'c-devices', 250, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa001-2025-dental', 'FSA001-2025', 'c-dental', 850, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa001-2025-vision', 'FSA001-2025', 'c-vision', 400, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa001-2025-rx', 'FSA001-2025', 'c-rx', 450, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa001-2025-mental', 'FSA001-2025', 'c-mental', 300, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa001-dental', 'FSA001-2026', 'c-dental', 400, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-rx', 'FSA001-2026', 'c-rx', 300, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa001-vision', 'FSA001-2026', 'c-vision', 250, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa005-2023-dental', 'FSA005-2023', 'c-dental', 500, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa005-2023-rx', 'FSA005-2023', 'c-rx', 350, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa005-2023-vision', 'FSA005-2023', 'c-vision', 300, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa005-2024-dental', 'FSA005-2024', 'c-dental', 650, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa005-2024-rx', 'FSA005-2024', 'c-rx', 400, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa005-2024-mental', 'FSA005-2024', 'c-mental', 300, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa005-2025-dental', 'FSA005-2025', 'c-dental', 600, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa005-2025-vision', 'FSA005-2025', 'c-vision', 400, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa005-2025-rx', 'FSA005-2025', 'c-rx', 400, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa005-2025-devices', 'FSA005-2025', 'c-devices', 150, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa005-dental', 'FSA005-2026', 'c-dental', 500, 90, '2026-01-01', '2026-12-31'),
 ('b-fsa005-2026-vision', 'FSA005-2026', 'c-vision', 150, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa005-2026-rx', 'FSA005-2026', 'c-rx', 100, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa007-2023-dental', 'FSA007-2023', 'c-dental', 500, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa007-2023-mental', 'FSA007-2023', 'c-mental', 300, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa007-2023-rx', 'FSA007-2023', 'c-rx', 300, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa007-2023-vision', 'FSA007-2023', 'c-vision', 350, 75, '2023-01-01', '2023-12-31'),
 ('b-fsa007-2024-dental', 'FSA007-2024', 'c-dental', 600, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa007-2024-devices', 'FSA007-2024', 'c-devices', 200, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa007-2024-firstaid', 'FSA007-2024', 'c-firstaid', 150, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa007-2024-rx', 'FSA007-2024', 'c-rx', 400, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa007-2024-vision', 'FSA007-2024', 'c-vision', 400, 75, '2024-01-01', '2024-12-31'),
 ('b-fsa007-2025-dental', 'FSA007-2025', 'c-dental', 650, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa007-2025-mental', 'FSA007-2025', 'c-mental', 300, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa007-2025-other', 'FSA007-2025', 'c-other', 150, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa007-2025-rx', 'FSA007-2025', 'c-rx', 400, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa007-2025-vision', 'FSA007-2025', 'c-vision', 450, 75, '2025-01-01', '2025-12-31'),
 ('b-fsa007-2026-dental', 'FSA007-2026', 'c-dental', 600, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa007-2026-firstaid', 'FSA007-2026', 'c-firstaid', 200, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa007-2026-mental', 'FSA007-2026', 'c-mental', 300, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa007-2026-rx', 'FSA007-2026', 'c-rx', 400, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa007-2026-vision', 'FSA007-2026', 'c-vision', 400, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa007-dental', 'FSA007-2027', 'c-dental', 400, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa007-firstaid', 'FSA007-2027', 'c-firstaid', 100, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa007-mental', 'FSA007-2027', 'c-mental', 300, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa007-rx', 'FSA007-2027', 'c-rx', 300, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa007-vision', 'FSA007-2027', 'c-vision', 200, 75, '2027-01-01', '2027-12-31'),
 ('b-fsa009-dental', 'FSA009-2026', 'c-dental', 400, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa009-devices', 'FSA009-2026', 'c-devices', 150, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa009-mental', 'FSA009-2026', 'c-mental', 300, 75, '2026-01-01', '2026-12-31'),
 ('b-fsa009-rx', 'FSA009-2026', 'c-rx', 200, 75, '2026-01-01', '2026-12-31');

INSERT INTO transactions
 (transaction_id, account_id, category_id, amount, transaction_date, description) VALUES
 ('T001', 'FSA001', 'c-dental', 100, '2026-01-01', 'dental cleaning'),
 ('T002', 'FSA001', 'c-dental', 200, '2026-03-03', 'dental filling'),
 ('T003', 'FSA001', 'c-vision', 150, '2026-03-04', 'glasses'),
 ('T004', 'FSA001', 'c-rx', 120, '2026-03-05', 'prescription'),
 ('T005', 'FSA001', 'c-devices', 100, '2026-03-06', 'blood pressure monitor'),
 ('T006', 'FSA001', 'c-mental', 80, '2026-03-07', 'therapy session'),
 ('T007', 'FSA001', 'c-firstaid', 49, '2026-03-08', 'first aid kit'),
 ('T008', 'FSA001', 'c-other', 30, '2026-03-09', 'other'),
 ('T009', 'FSA001', 'c-dental', 25, '2025-12-31', 'last day of 2025'),
 ('T010', 'FSA001', 'c-dental', 790, '2025-06-15', '2025 dental work'),
 ('T011', 'FSA001', 'c-dental', 800, '2024-06-15', '2024 dental work'),
 ('T012', 'FSA001', 'c-dental', 700, '2023-06-15', '2023 dental work'),
 ('T020', 'FSA005', 'c-dental', 850, '2026-03-03', 'dental work'),
 ('T022', 'FSA007', 'c-dental', 500, '2026-02-15', '2026 dental work'),
 ('T023', 'FSA007', 'c-vision', 150, '2027-01-05', '2027 spending'),
 ('T024', 'FSA007', 'c-dental', 450, '2023-02-15', '2023 dental work'),
 ('T025', 'FSA007', 'c-dental', 600, '2024-02-15', '2024 dental work'),
 ('T026', 'FSA007', 'c-dental', 700, '2025-02-15', '2025 dental work'),
 ('T031', 'FSA009', 'c-mental', 240, '2026-07-15', 'therapy sessions'),
 ('T032', 'FSA007', 'c-dental', 180, '2027-01-04', 'dental cleaning'),
 ('T033', 'FSA007', 'c-rx', 45, '2027-01-07', 'prescription'),
 ('T034', 'FSA007', 'c-firstaid', 25, '2027-01-08', 'bandages'),
 ('T035', 'FSA007', 'c-mental', 90, '2027-01-09', 'therapy session'),
 ('T039', 'FSA009', 'c-dental', 260, '2026-03-12', 'dental crown'),
 ('T040', 'FSA009', 'c-rx', 120, '2026-05-20', 'prescription'),
 ('T041', 'FSA009', 'c-devices', 80, '2026-10-02', 'heating pad'),
 ('T042', 'FSA007', 'c-vision', 300, '2023-04-15', '2023 eye care'),
 ('T043', 'FSA007', 'c-rx', 250, '2023-06-15', '2023 prescriptions'),
 ('T044', 'FSA007', 'c-mental', 200, '2023-08-15', '2023 therapy'),
 ('T045', 'FSA007', 'c-vision', 380, '2024-04-15', '2024 eye care'),
 ('T046', 'FSA007', 'c-rx', 320, '2024-06-15', '2024 prescriptions'),
 ('T047', 'FSA007', 'c-devices', 200, '2024-08-15', '2024 medical device'),
 ('T048', 'FSA007', 'c-firstaid', 150, '2024-10-15', '2024 first aid supplies'),
 ('T049', 'FSA007', 'c-vision', 420, '2025-04-15', '2025 eye care'),
 ('T050', 'FSA007', 'c-rx', 380, '2025-06-15', '2025 prescriptions'),
 ('T051', 'FSA007', 'c-mental', 250, '2025-08-15', '2025 therapy'),
 ('T052', 'FSA007', 'c-other', 150, '2025-10-15', '2025 other'),
 ('T053', 'FSA007', 'c-vision', 300, '2026-04-15', '2026 eye care'),
 ('T054', 'FSA007', 'c-rx', 250, '2026-06-15', '2026 prescriptions'),
 ('T055', 'FSA007', 'c-mental', 200, '2026-08-15', '2026 therapy'),
 ('T056', 'FSA007', 'c-firstaid', 150, '2026-10-15', '2026 first aid supplies'),
 ('T066', 'FSA001', 'c-vision', 400, '2023-03-20', '2023 eye care'),
 ('T067', 'FSA001', 'c-rx', 450, '2023-08-10', '2023 prescriptions'),
 ('T068', 'FSA001', 'c-mental', 250, '2023-10-05', '2023 therapy'),
 ('T069', 'FSA001', 'c-vision', 350, '2024-03-20', '2024 eye care'),
 ('T070', 'FSA001', 'c-rx', 425, '2024-08-10', '2024 prescriptions'),
 ('T071', 'FSA001', 'c-devices', 250, '2024-09-12', '2024 medical device'),
 ('T072', 'FSA001', 'c-firstaid', 150, '2024-11-02', '2024 first aid supplies'),
 ('T073', 'FSA001', 'c-vision', 380, '2025-03-20', '2025 eye care'),
 ('T074', 'FSA001', 'c-rx', 400, '2025-08-10', '2025 prescriptions'),
 ('T075', 'FSA001', 'c-mental', 245, '2025-10-05', '2025 therapy'),
 ('T076', 'FSA005', 'c-dental', 500, '2023-02-14', '2023 dental work'),
 ('T077', 'FSA005', 'c-rx', 300, '2023-06-01', '2023 prescriptions'),
 ('T078', 'FSA005', 'c-vision', 250, '2023-09-18', '2023 eye care'),
 ('T079', 'FSA005', 'c-dental', 600, '2024-02-14', '2024 dental work'),
 ('T080', 'FSA005', 'c-rx', 350, '2024-06-01', '2024 prescriptions'),
 ('T081', 'FSA005', 'c-mental', 300, '2024-09-18', '2024 therapy'),
 ('T082', 'FSA005', 'c-firstaid', 80, '2024-11-20', '2024 first aid supplies'),
 ('T083', 'FSA005', 'c-dental', 550, '2025-02-14', '2025 dental work'),
 ('T084', 'FSA005', 'c-vision', 400, '2025-04-22', '2025 eye care'),
 ('T085', 'FSA005', 'c-rx', 380, '2025-07-09', '2025 prescriptions'),
 ('T086', 'FSA005', 'c-devices', 120, '2025-10-30', '2025 medical device'),
 ('T087', 'FSA005', 'c-vision', 90, '2026-05-10', 'eye exam'),
 ('T088', 'FSA005', 'c-rx', 60, '2026-07-22', 'prescription');
