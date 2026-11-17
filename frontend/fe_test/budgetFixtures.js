// Real responses captured from the FastAPI backend on the committed JSON cache
// (data/*.json), user u00122344, account FSA001, as_of 2026-10-16.

// GET /api/budget-setup?...&year=2026 (every category already has a budget)
export const SETUP_2026 = {
  "account": {
    "account_id": "FSA001",
    "account_number": "****4821"
  },
  "plan_year": {
    "plan_year_id": "FSA001-2026",
    "year": 2026,
    "start_date": "2026-01-01",
    "end_date": "2026-12-31"
  },
  "plan_years": [
    2026,
    2025,
    2024,
    2023,
    2022
  ],
  "categories": [
    {
      "category_id": "c-dental",
      "category_name": "Dental"
    },
    {
      "category_id": "c-vision",
      "category_name": "Vision"
    },
    {
      "category_id": "c-rx",
      "category_name": "Prescriptions"
    },
    {
      "category_id": "c-devices",
      "category_name": "Medical devices"
    },
    {
      "category_id": "c-mental",
      "category_name": "Mental health"
    },
    {
      "category_id": "c-firstaid",
      "category_name": "First aid"
    },
    {
      "category_id": "c-other",
      "category_name": "Other"
    }
  ],
  "budgets": [
    {
      "budget_id": "b-fsa001-dental",
      "category_id": "c-dental",
      "category": "Dental",
      "amount": 400.0,
      "alert_threshold": 75.0,
      "threshold_amount": 300.0,
      "start_date": "2026-01-01",
      "end_date": "2026-12-31",
      "spent": 300.0,
      "remaining": 100.0,
      "threshold_reached": true,
      "exceeded": false
    },
    {
      "budget_id": "b-fsa001-devices",
      "category_id": "c-devices",
      "category": "Medical devices",
      "amount": 200.0,
      "alert_threshold": 75.0,
      "threshold_amount": 150.0,
      "start_date": "2026-01-01",
      "end_date": "2026-12-31",
      "spent": 100.0,
      "remaining": 100.0,
      "threshold_reached": false,
      "exceeded": false
    },
    {
      "budget_id": "b-fsa001-firstaid",
      "category_id": "c-firstaid",
      "category": "First aid",
      "amount": 100.0,
      "alert_threshold": 75.0,
      "threshold_amount": 75.0,
      "start_date": "2026-01-01",
      "end_date": "2026-12-31",
      "spent": 49.0,
      "remaining": 51.0,
      "threshold_reached": false,
      "exceeded": false
    },
    {
      "budget_id": "b-fsa001-mental",
      "category_id": "c-mental",
      "category": "Mental health",
      "amount": 300.0,
      "alert_threshold": 75.0,
      "threshold_amount": 225.0,
      "start_date": "2026-01-01",
      "end_date": "2026-12-31",
      "spent": 80.0,
      "remaining": 220.0,
      "threshold_reached": false,
      "exceeded": false
    },
    {
      "budget_id": "b-fsa001-other",
      "category_id": "c-other",
      "category": "Other",
      "amount": 100.0,
      "alert_threshold": 75.0,
      "threshold_amount": 75.0,
      "start_date": "2026-01-01",
      "end_date": "2026-12-31",
      "spent": 30.0,
      "remaining": 70.0,
      "threshold_reached": false,
      "exceeded": false
    },
    {
      "budget_id": "b-fsa001-rx",
      "category_id": "c-rx",
      "category": "Prescriptions",
      "amount": 300.0,
      "alert_threshold": 75.0,
      "threshold_amount": 225.0,
      "start_date": "2026-01-01",
      "end_date": "2026-12-31",
      "spent": 120.0,
      "remaining": 180.0,
      "threshold_reached": false,
      "exceeded": false
    },
    {
      "budget_id": "b-fsa001-vision",
      "category_id": "c-vision",
      "category": "Vision",
      "amount": 250.0,
      "alert_threshold": 75.0,
      "threshold_amount": 187.5,
      "start_date": "2026-01-01",
      "end_date": "2026-12-31",
      "spent": 150.0,
      "remaining": 100.0,
      "threshold_reached": false,
      "exceeded": false
    }
  ]
};

// GET /api/budget-setup?...&year=2025 (no budgets yet)
export const SETUP_2025 = {
  "account": {
    "account_id": "FSA001",
    "account_number": "****4821"
  },
  "plan_year": {
    "plan_year_id": "FSA001-2025",
    "year": 2025,
    "start_date": "2025-01-01",
    "end_date": "2025-12-31"
  },
  "plan_years": [
    2026,
    2025,
    2024,
    2023,
    2022
  ],
  "categories": [
    {
      "category_id": "c-dental",
      "category_name": "Dental"
    },
    {
      "category_id": "c-vision",
      "category_name": "Vision"
    },
    {
      "category_id": "c-rx",
      "category_name": "Prescriptions"
    },
    {
      "category_id": "c-devices",
      "category_name": "Medical devices"
    },
    {
      "category_id": "c-mental",
      "category_name": "Mental health"
    },
    {
      "category_id": "c-firstaid",
      "category_name": "First aid"
    },
    {
      "category_id": "c-other",
      "category_name": "Other"
    }
  ],
  "budgets": []
};

// POST /api/budgets: Dental $150 at 80% for 2025 (201)
export const CREATED_DENTAL_2025 = {
  "budget_id": "budget-3f9c2a1b7e4d",
  "category_id": "c-dental",
  "category": "Dental",
  "amount": 150.0,
  "alert_threshold": 80.0,
  "threshold_amount": 120.0,
  "start_date": "2025-01-01",
  "end_date": "2025-12-31",
  "spent": 1840.0,
  "remaining": -1690.0,
  "threshold_reached": true,
  "exceeded": true
};

// GET /api/budget-setup?...&year=2025 after that POST
export const SETUP_2025_AFTER = {
  "account": {
    "account_id": "FSA001",
    "account_number": "****4821"
  },
  "plan_year": {
    "plan_year_id": "FSA001-2025",
    "year": 2025,
    "start_date": "2025-01-01",
    "end_date": "2025-12-31"
  },
  "plan_years": [
    2026,
    2025,
    2024,
    2023,
    2022
  ],
  "categories": [
    {
      "category_id": "c-dental",
      "category_name": "Dental"
    },
    {
      "category_id": "c-vision",
      "category_name": "Vision"
    },
    {
      "category_id": "c-rx",
      "category_name": "Prescriptions"
    },
    {
      "category_id": "c-devices",
      "category_name": "Medical devices"
    },
    {
      "category_id": "c-mental",
      "category_name": "Mental health"
    },
    {
      "category_id": "c-firstaid",
      "category_name": "First aid"
    },
    {
      "category_id": "c-other",
      "category_name": "Other"
    }
  ],
  "budgets": [
    {
      "budget_id": "budget-3f9c2a1b7e4d",
      "category_id": "c-dental",
      "category": "Dental",
      "amount": 150.0,
      "alert_threshold": 80.0,
      "threshold_amount": 120.0,
      "start_date": "2025-01-01",
      "end_date": "2025-12-31",
      "spent": 1840.0,
      "remaining": -1690.0,
      "threshold_reached": true,
      "exceeded": true
    }
  ]
};
