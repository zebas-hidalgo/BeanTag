/**
 * Guilt-free ritual & streak tracker (Gentler Streak approach: 1-day rest grace,
 * weekly rhythm circles Mon-Sun, warm copy with zero punishment).
 */

const STREAK_CACHE_KEY = 'beantag-streak-cache-v1';

const DAY_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MILESTONES = [
  { target: 1, label: 'Primera taza' },
  { target: 3, label: '3 tazas' },
  { target: 5, label: '5 tazas' },
  { target: 10, label: '10 tazas' },
  { target: 25, label: '25 tazas' },
  { target: 50, label: '50 tazas' },
  { target: 100, label: '100 tazas' }
];

export function parseLocalDayKey(rawDate) {
  if (!rawDate) return null;
  let d;
  if (rawDate instanceof Date) {
    d = new Date(rawDate.getTime());
  } else {
    const str = String(rawDate).trim();
    // Handle SQLite "YYYY-MM-DD HH:MM:SS" safely as local or UTC
    const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(str)
      ? str.replace(' ', 'T') + (str.endsWith('Z') ? '' : 'Z')
      : str;
    d = new Date(normalized);
    if (Number.isNaN(d.getTime())) {
      d = new Date(str);
    }
  }
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysToDate(dateObj, deltaDays) {
  const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  d.setDate(d.getDate() + deltaDays);
  return d;
}

function getMondayOfWeek(dateObj) {
  const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  const jsDay = d.getDay(); // 0=Sun..6=Sat
  const offset = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + offset);
  return d;
}

function computeNextMilestone(totalBrews) {
  const next = MILESTONES.find((m) => totalBrews < m.target) || MILESTONES[MILESTONES.length - 1];
  const prevIdx = MILESTONES.findIndex((m) => m.target === next.target) - 1;
  const floor = prevIdx >= 0 ? MILESTONES[prevIdx].target : 0;
  const span = Math.max(1, next.target - floor);
  const pct = totalBrews >= next.target
    ? 100
    : Math.max(4, Math.min(99, Math.round(((totalBrews - floor) / span) * 100)));
  return {
    target: next.target,
    label: next.label,
    progressPct: pct
  };
}

export function computeBrewStreak(recipes = [], nowDate = new Date()) {
  const safeRecipes = Array.isArray(recipes) ? recipes.filter(Boolean) : [];
  const todayLocal = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const todayKey = parseLocalDayKey(todayLocal);
  const yesterdayKey = parseLocalDayKey(addDaysToDate(todayLocal, -1));
  const currentMonthPrefix = `${todayLocal.getFullYear()}-${String(todayLocal.getMonth() + 1).padStart(2, '0')}`;

  const countsByDay = new Map();
  const methodCounts = new Map();
  const coffeeCounts = new Map();
  let monthBrews = 0;

  for (const r of safeRecipes) {
    const dk = parseLocalDayKey(r.created_at);
    if (dk) {
      countsByDay.set(dk, (countsByDay.get(dk) || 0) + 1);
      if (dk.startsWith(currentMonthPrefix)) monthBrews += 1;
    }
    const cleanMethod = String(r.method || '').replace(/\s*\(.*\)\s*$/, '').trim();
    if (cleanMethod) {
      methodCounts.set(cleanMethod, (methodCounts.get(cleanMethod) || 0) + 1);
    }
    const coffeeName = String(r.batch_name || '').trim();
    if (coffeeName && coffeeName !== 'Café de Especialidad') {
      coffeeCounts.set(coffeeName, (coffeeCounts.get(coffeeName) || 0) + 1);
    }
  }

  const monday = getMondayOfWeek(todayLocal);
  const activeDaysThisWeek = DAY_LABELS.map((label, idx) => {
    const d = addDaysToDate(monday, idx);
    const dateKey = parseLocalDayKey(d);
    return {
      key: `${idx}-${label}`,
      label,
      dateKey,
      count: countsByDay.get(dateKey) || 0,
      isToday: dateKey === todayKey,
      isFuture: dateKey > todayKey
    };
  });

  const weekActiveCount = activeDaysThisWeek.filter((d) => d.count > 0).length;
  const brewedToday = (countsByDay.get(todayKey) || 0) > 0;

  // Consecutive streak ending today or yesterday (1-day grace so rest days don't punish)
  let currentStreakDays = 0;
  let anchor = null;
  if (brewedToday) {
    anchor = todayLocal;
  } else if ((countsByDay.get(yesterdayKey) || 0) > 0) {
    anchor = addDaysToDate(todayLocal, -1);
  }
  if (anchor) {
    let cursor = anchor;
    while (true) {
      const k = parseLocalDayKey(cursor);
      if ((countsByDay.get(k) || 0) > 0) {
        currentStreakDays += 1;
        cursor = addDaysToDate(cursor, -1);
      } else {
        break;
      }
    }
  }

  const topEntry = (map) => {
    let bestKey = '';
    let bestCount = -1;
    for (const [k, c] of map.entries()) {
      if (c > bestCount) {
        bestKey = k;
        bestCount = c;
      }
    }
    return bestKey;
  };

  const totalBrews = safeRecipes.length;
  const favoriteMethod = topEntry(methodCounts) || 'Filtro';
  const recentCoffee = String(safeRecipes[0]?.batch_name || '').trim();
  const favoriteCoffee = topEntry(coffeeCounts) || recentCoffee || 'Tu café favorito';
  const uniqueMethods = methodCounts.size;

  let ritualTone = 'fresh';
  let ritualMessage = 'Tu primera taza inicia tu ritual';
  if (totalBrews > 0 && brewedToday) {
    ritualTone = 'fulfilled';
    ritualMessage = currentStreakDays >= 2
      ? `Ritual de hoy cumplido · ${currentStreakDays} días en ritmo`
      : 'Ritual de hoy cumplido · gran taza';
  } else if (currentStreakDays > 0) {
    ritualTone = 'ready';
    ritualMessage = currentStreakDays === 1
      ? 'Ayer disfrutaste una taza — hoy te espera otra'
      : `Llevas ${currentStreakDays} días en ritmo — tu taza de hoy te espera`;
  } else if (totalBrews > 0) {
    ritualTone = 'gentle';
    ritualMessage = 'Cada taza suma, sin presión — retomemos cuando quieras';
  }

  return {
    totalBrews,
    monthBrews,
    activeDaysThisWeek,
    weekActiveCount,
    currentStreakDays,
    brewedToday,
    favoriteMethod,
    favoriteCoffee,
    uniqueMethods,
    ritualTone,
    ritualMessage,
    nextMilestone: computeNextMilestone(totalBrews)
  };
}

export function saveCachedStreakStats(recipes = []) {
  const stats = computeBrewStreak(recipes);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STREAK_CACHE_KEY, JSON.stringify({
        ...stats,
        cachedAt: Date.now()
      }));
    } catch (_) {}
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('beantag-streak-updated'));
  }
  return stats;
}

export function readCachedStreakStats() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STREAK_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch (_) {
    return null;
  }
}
