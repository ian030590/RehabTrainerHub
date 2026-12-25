export const defaultRehabTimeZone = 'Asia/Taipei';

export const achievementDefinitions = [
  { id: 'streak-7-days', title: '連續訓練 7 天', requiredDays: 7 },
  { id: 'streak-14-days', title: '連續訓練 14 天', requiredDays: 14 },
  { id: 'streak-21-days', title: '連續訓練 21 天', requiredDays: 21 },
  { id: 'streak-1-month', title: '連續訓練 1 個月', requiredDays: 30 },
  { id: 'streak-2-months', title: '連續訓練 2 個月', requiredDays: 60 },
  { id: 'streak-3-months', title: '連續訓練 3 個月', requiredDays: 90 },
  { id: 'streak-4-months', title: '連續訓練 4 個月', requiredDays: 120 },
  { id: 'streak-5-months', title: '連續訓練 5 個月', requiredDays: 150 },
  { id: 'streak-6-months', title: '連續訓練 6 個月', requiredDays: 180 },
  { id: 'streak-1-year', title: '連續訓練 1 年', requiredDays: 365 },
  { id: 'streak-2-years', title: '連續訓練 2 年', requiredDays: 730 },
  { id: 'streak-3-years', title: '連續訓練 3 年', requiredDays: 1095 },
  { id: 'streak-4-years', title: '連續訓練 4 年', requiredDays: 1460 },
  { id: 'streak-5-years', title: '連續訓練 5 年', requiredDays: 1825 },
];

export function GetServerDate(now = new Date(), timeZone = defaultRehabTimeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function BuildProgressSummary(rows, serverDate, timeZone = defaultRehabTimeZone) {
  const validRows = rows.filter((row) => (
    IsDateKey(row.training_date) && row.training_date <= serverDate
  ));
  const trainingDates = [...new Set(validRows.map((row) => row.training_date))].sort();
  const startedOn = trainingDates[0] ?? null;
  const lastTrainingDate = trainingDates.at(-1) ?? null;
  const currentStreak = HasActiveStreak(lastTrainingDate, serverDate)
    ? CountConsecutiveDays(new Set(trainingDates), lastTrainingDate)
    : 0;
  // An earned achievement stays earned, so it is judged by the longest streak in the history.
  const longestStreak = LongestStreak(trainingDates);
  const weekStart = AddDays(serverDate, -((new Date(`${serverDate}T00:00:00Z`).getUTCDay() + 6) % 7));
  const todayRows = validRows.filter((row) => row.training_date === serverDate);
  const distinctModules = new Set(
    todayRows.map((row) => `${row.module_id || ''}:${row.game_id || ''}`),
  ).size;
  const recentModules = [];
  const recentModuleIds = new Set();
  const playCounts = new Map();
  for (const row of rows) {
    const moduleId = row.game_id || row.module_id;
    if (!moduleId) continue;
    if (recentModules.length < 3 && !recentModuleIds.has(moduleId)) {
      recentModuleIds.add(moduleId);
      recentModules.push({
        moduleId,
        gameId: row.game_id || null,
        playedAt: row.created_at || null,
      });
    }
    const timestamp = row.created_at?.replace(' ', 'T');
    const time = Date.parse(timestamp && /(?:Z|[+-]\d{2}:\d{2})$/.test(timestamp) ? timestamp : `${timestamp}Z`);
    const summary = playCounts.get(moduleId) ?? { gameId: moduleId, count: 0, lastPlayedAt: null, time: -Infinity };
    summary.count++;
    if (time > summary.time) {
      summary.time = time;
      summary.lastPlayedAt = row.created_at;
    }
    playCounts.set(moduleId, summary);
  }

  return {
    serverDate,
    timeZone,
    startedOn,
    daysSinceStart: startedOn ? DateDifference(startedOn, serverDate) + 1 : 0,
    rehabilitationDays: currentStreak,
    totalRehabilitationDays: trainingDates.length,
    weekRehabilitationDays: trainingDates.filter(date => date >= weekStart && date <= serverDate).length,
    recentModules,
    playCounts: [...playCounts.values()].flatMap(({ gameId, count, lastPlayedAt }) => (
      lastPlayedAt ? [{ gameId, count, lastPlayedAt }] : []
    )),
    dailyTasks: [
      CreateDailyTask('complete-one', '完成 1 次訓練', todayRows.length, 1),
      CreateDailyTask('complete-three', '完成 3 次訓練', todayRows.length, 3),
      CreateDailyTask('use-two-modules', '完成 2 種不同模組', distinctModules, 2),
    ],
    achievements: achievementDefinitions.map((achievement) => ({
      ...achievement,
      achieved: longestStreak >= achievement.requiredDays,
    })),
  };
}

function CreateDailyTask(id, title, current, target) {
  return {
    id,
    title,
    current: Math.min(current, target),
    target,
    completed: current >= target,
  };
}

function HasActiveStreak(lastTrainingDate, serverDate) {
  if (!lastTrainingDate) return false;
  return lastTrainingDate === serverDate || lastTrainingDate === AddDays(serverDate, -1);
}

function CountConsecutiveDays(trainingDates, lastTrainingDate) {
  let streak = 0;
  let cursor = lastTrainingDate;
  while (trainingDates.has(cursor)) {
    streak += 1;
    cursor = AddDays(cursor, -1);
  }
  return streak;
}

function LongestStreak(sortedDates) {
  let longest = 0;
  let streak = 0;
  sortedDates.forEach((date, index) => {
    streak = index && AddDays(sortedDates[index - 1], 1) === date ? streak + 1 : 1;
    longest = Math.max(longest, streak);
  });
  return longest;
}

function IsDateKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function AddDays(dateKey, days) {
  const date = DateFromKey(dateKey);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function DateDifference(startDate, endDate) {
  return Math.floor((DateFromKey(endDate).getTime() - DateFromKey(startDate).getTime()) / 86400000);
}

function DateFromKey(dateKey) {
  return new Date(`${dateKey}T00:00:00.000Z`);
}
