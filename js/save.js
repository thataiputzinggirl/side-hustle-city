// Progress lives in the browser's localStorage, so players can come back later.
const KEY = 'side-hustle-city-save-v1';

export function defaultSave() {
  return {
    money: 0, stars: 0, earned: 0, jobs: 0, tickets: 0, ticketCost: 0,
    owned: ['rust'], car: 'rust', unlocked: [true, false, false, false],
    won: false, playTime: 0, pos: null, dayT: 0.08, muted: false,
  };
}

export function hasSave() {
  try { return !!localStorage.getItem(KEY); } catch { return false; }
}

export function loadSave() {
  const base = defaultSave();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const data = JSON.parse(raw);
    return { ...base, ...data, unlocked: [true, ...(data.unlocked || []).slice(1, 4).map(Boolean)].concat([false, false, false]).slice(0, 4) };
  } catch {
    return base;
  }
}

export function writeSave(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage full or blocked: keep playing */ }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ }
}
