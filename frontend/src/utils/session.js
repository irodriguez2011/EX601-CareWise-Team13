// The signed-in person's name, kept for this browser tab once the dashboard has loaded it,
// so every page's sidebar can show it (there is no login yet; ?user_id= picks the person).
const KEY = 'carewise-user-names';

function names() {
  try { return JSON.parse(window.sessionStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}

export function rememberUser(user) {
  if (!user?.user_id || !user?.name) return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ ...names(), [user.user_id]: user.name }));
  } catch { /* storage off: the sidebar just shows no name */ }
}

export function knownUserName(userId) {
  return userId ? names()[userId] ?? null : null;
}
