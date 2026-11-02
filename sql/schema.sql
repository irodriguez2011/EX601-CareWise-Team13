-- CareWise schema for the dashboard slice (Checkpoint 1, Section 5 domain model).
-- One table per entity; derived values (spent, remaining, deadline notice) are
-- NOT stored (ADR-003). Tables of the budget-alert and products slices are not
-- here (DASH-ADR-003). PostgreSQL only (DASH-ADR-004).

CREATE TABLE users (
    user_id   VARCHAR(40)  PRIMARY KEY,
    name      VARCHAR(100) NOT NULL,
    username  VARCHAR(50)  NOT NULL UNIQUE,
    email     VARCHAR(150) NOT NULL UNIQUE
);

CREATE TABLE spending_categories (
    category_id    VARCHAR(40)  PRIMARY KEY,
    category_name  VARCHAR(80)  NOT NULL UNIQUE
);

CREATE TABLE fsa_accounts (
    account_id      VARCHAR(40) PRIMARY KEY,
    account_number  VARCHAR(40) NOT NULL,
    user_id         VARCHAR(40) NOT NULL REFERENCES users (user_id),
    account_status  VARCHAR(20) NOT NULL CHECK (account_status IN ('active', 'closed'))
);

CREATE TABLE plan_years (
    plan_year_id  VARCHAR(40)   PRIMARY KEY,
    account_id    VARCHAR(40)   NOT NULL REFERENCES fsa_accounts (account_id),
    year_number   INTEGER       NOT NULL,
    total_amount  NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
    start_date    DATE          NOT NULL,
    end_date      DATE          NOT NULL,
    CHECK (end_date >= start_date),
    UNIQUE (account_id, year_number)
);

-- A plan year has at most one grace period (UNIQUE on plan_year_id).
CREATE TABLE grace_periods (
    grace_period_id  VARCHAR(40) PRIMARY KEY,
    plan_year_id     VARCHAR(40) NOT NULL UNIQUE REFERENCES plan_years (plan_year_id),
    start_date       DATE        NOT NULL,
    end_date         DATE        NOT NULL,
    CHECK (end_date >= start_date)
);

-- Rules 1 and 2: amount > 0, alert threshold > 0 and <= 100 (percent).
CREATE TABLE category_budgets (
    budget_id       VARCHAR(40)   PRIMARY KEY,
    plan_year_id    VARCHAR(40)   NOT NULL REFERENCES plan_years (plan_year_id),
    category_id     VARCHAR(40)   NOT NULL REFERENCES spending_categories (category_id),
    budget_amount   NUMERIC(12,2) NOT NULL CHECK (budget_amount > 0),
    alert_threshold NUMERIC(5,2)  NOT NULL CHECK (alert_threshold > 0 AND alert_threshold <= 100),
    start_date      DATE          NOT NULL,
    end_date        DATE          NOT NULL,
    CHECK (end_date >= start_date)
);

-- Recorded facts. Spent amounts are always summed from this table.
CREATE TABLE transactions (
    transaction_id    VARCHAR(40)   PRIMARY KEY,
    account_id        VARCHAR(40)   NOT NULL REFERENCES fsa_accounts (account_id),
    category_id       VARCHAR(40)   NOT NULL REFERENCES spending_categories (category_id),
    amount            NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    transaction_date  DATE          NOT NULL,
    description       VARCHAR(200)  NOT NULL DEFAULT ''
);

CREATE INDEX idx_plan_years_account ON plan_years (account_id);
CREATE INDEX idx_transactions_account_date ON transactions (account_id, transaction_date);
