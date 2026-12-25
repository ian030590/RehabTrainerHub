import { BuildProgressSummary, GetServerDate } from '../../functions/_lib/progress.js';
import { guestHistoryLimit, ParseActivityTime, type LobbyActivity } from '../lobbyActivityHistory.js';

/** Applies the server's counting rules to the list kept in this browser. */
export function BuildGuestProgress(history: readonly LobbyActivity[]) {
  const summary = BuildProgressSummary(history.map(({ gameId, playedAt }) => ({
    training_date: GetServerDate(new Date(ParseActivityTime(playedAt))), game_id: gameId, module_id: null, created_at: playedAt,
  })), GetServerDate(new Date()));
  const isFull = history.length >= guestHistoryLimit;
  // A full list has dropped older entries, so a streak that covers every stored day may be longer.
  const isStreakOpen = isFull && summary.rehabilitationDays > 0 && summary.rehabilitationDays === summary.totalRehabilitationDays;
  // Likewise a full list whose days all fall in this week may have dropped days of this week.
  const isWeekOpen = isFull && summary.weekRehabilitationDays === summary.totalRehabilitationDays;
  return {
    summary,
    weekDays: isWeekOpen ? `${summary.weekRehabilitationDays}+` : summary.weekRehabilitationDays,
    streak: isStreakOpen ? `${summary.rehabilitationDays}+` : summary.rehabilitationDays,
    totalSessions: isFull ? `${history.length}+` : history.length,
    practiceDays: isFull ? `${summary.totalRehabilitationDays}+` : summary.totalRehabilitationDays,
    isFull,
  };
}
