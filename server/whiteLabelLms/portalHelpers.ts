export interface LearningProgressSummary {
  completed: number;
  inProgress: number;
  notStarted: number;
  total: number;
  percent: number;
  statusMessage: string;
}

export function computeLearningProgress(counts: {
  completed: number;
  inProgress: number;
  notStarted: number;
}): LearningProgressSummary {
  const completed = Math.max(0, Math.floor(counts.completed));
  const inProgress = Math.max(0, Math.floor(counts.inProgress));
  const notStarted = Math.max(0, Math.floor(counts.notStarted));
  const total = completed + inProgress + notStarted;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  let statusMessage = 'Start your first lesson to track progress.';
  if (total > 0 && percent >= 90) {
    statusMessage = 'Outstanding momentum. Keep going!';
  } else if (total > 0 && percent >= 70) {
    statusMessage = 'Strong progress. Keep learning!';
  } else if (total > 0 && percent >= 30) {
    statusMessage = 'Steady progress. Stay consistent!';
  } else if (total > 0) {
    statusMessage = 'Great start. One lesson at a time!';
  }

  return { completed, inProgress, notStarted, total, percent, statusMessage };
}

export interface StudyStreakDay {
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  date: string;
  active: boolean;
}

export interface StudyStreakSummary {
  streakDays: number;
  weekDays: StudyStreakDay[];
  activeDaysThisWeek: number;
  encouragement: string;
}

const WEEK_LABELS: readonly StudyStreakDay['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeStudyStreak(
  activeDates: Iterable<string>,
  now: Date = new Date(),
): StudyStreakSummary {
  const dateSet = new Set<string>();
  for (const raw of activeDates) {
    const trimmed = String(raw).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      dateSet.add(trimmed);
    }
  }

  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  // Consecutive streak ending today (or yesterday if today not logged yet).
  let streakDays = 0;
  const cursor = new Date(todayUtc.getTime());
  if (!dateSet.has(toIsoDate(cursor))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  while (dateSet.has(toIsoDate(cursor))) {
    streakDays += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  // Current Monday-to-Sunday window.
  const utcDay = todayUtc.getUTCDay(); // 0=Sun..6=Sat
  const offsetFromMonday = utcDay === 0 ? 6 : utcDay - 1;
  const monday = new Date(todayUtc.getTime());
  monday.setUTCDate(todayUtc.getUTCDate() - offsetFromMonday);

  const weekDays: StudyStreakDay[] = WEEK_LABELS.map((day, idx) => {
    const d = new Date(monday.getTime());
    d.setUTCDate(monday.getUTCDate() + idx);
    const date = toIsoDate(d);
    return { day, date, active: dateSet.has(date) };
  });

  const activeDaysThisWeek = weekDays.filter((d) => d.active).length;
  const encouragement =
    streakDays >= 7
      ? 'Great! Keep going!'
      : streakDays >= 3
        ? 'Nice consistency this week!'
        : activeDaysThisWeek > 0
          ? 'Good start this week!'
          : 'Complete a lesson today to begin your streak.';

  return { streakDays, weekDays, activeDaysThisWeek, encouragement };
}

export function generateOpaqueCode(prefix: string, randomHex: string): string {
  const safePrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6) || 'LMS';
  const body = randomHex.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8);
  return `${safePrefix}-${body}`;
}
