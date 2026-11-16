// Frontend error log (DASH-ADR-015). Every failed API call is written to the browser
// console and kept in a capped in-memory list so it can be inspected or tested.

export const MAX_ERROR_LOG_ENTRIES = 50;
let entries = [];

export function logError({ url, status, message }) {
  const entry = { time: new Date().toISOString(), url, status, message };
  entries = [...entries, entry].slice(-MAX_ERROR_LOG_ENTRIES);
  console.error(`[CareWise API] ${entry.time} ${status} ${url} - ${message}`);
  return entry;
}

export function getErrorLog() {
  return [...entries];
}

export function clearErrorLog() {
  entries = [];
}

/** Friendly text for the page; the raw detail stays in the log. */
export function friendlyMessage(error) {
  switch (error?.status) {
    case 0: return "Can't reach the CareWise server. Check that the backend is running.";
    case 403: return "You don't have access to this account.";
    case 404: return 'Account or plan year not found.';
    default: return error?.message || 'Something went wrong.';
  }
}
