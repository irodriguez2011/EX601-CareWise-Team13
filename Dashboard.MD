# Populate FSA Account Balance on Dashboard
- User views their FSA account balance (total, spent, remaining) history in dashboard
- FSA annual deadline notification, including approved grace period, in dashboard (e.g., $500 expires in 30 days)


## ADR:
ADR-001: Display available FSA historical balance only up to 3 years on the Dashboard interface
Status: Accepted
Date: 2026-10-03 
## Context (the situation and the forces)
The original design allowed users to view balances across arbitrary date ranges (MMDDYYYY to MMDDYYYY) in addition to 3-year historical summaries. However, because standard FSA budgeting operates on an annual basis, custom date range filtering adds unnecessary complexity to the dashboard interface. To maintain the Single Responsibility Principle and Interface Segregation, custom date filtering is excluded from the current scope. Retaining full date range queries would require adding filter operations, additional UI components, and broader state management inside the Dashboard controller. Instead, the design restricts data retrieval to the current plan year and up to 3 preceding historical years, ensuring the dashboard remains lightweight, cohesive, and focused strictly on annual balance display.
## Decision (what you chose)
Retrieve and provide balance information limited strictly to the current plan year and up to three preceding historical years. Data will be fetched from the database and supplied to the presentation layer through a cached JSON structure to separate data retrieval concerns. Supporting custom date range selections would force the DashboardController and UI elements to handle dynamic date filtering and recalculation, lowering cohesion and overloading the dashboard contract. Limiting historical retrieval to fixed annual blocks preserves Interface Segregation and adheres to Single Responsibility by delegating complex date range calculations to potential future dedicated classes.
 ## Consequences (what it buys and what it costs)
+ Keeps the dashboard controller free from complex date-filtering logic and UI overhead.
+ Streamlines historical data fetching to direct yearly increments without custom date parsing.
- Fetching data requires temporary data caching.
- Requires connecting database and JSON.
