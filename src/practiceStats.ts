import { DAY_IN_MS, DEFAULT_EASE, MIN_EASE, MIN_RECENT_REVIEWS_FOR_STRONG, RECENT_RESULTS_LIMIT } from './appConstants';
import type { Direction, DirectionStats, ReviewResult, StatsMap, StrengthBucket } from './types';

export const getDirectionStats = (stats: StatsMap, cardId: string, direction: Direction): DirectionStats => (
  stats[cardId]?.[direction] ?? {
    streak: 0,
    reviews: 0,
    recentResults: [],
    ease: DEFAULT_EASE,
    intervalDays: 0,
    lastReviewedAt: null,
    dueAt: 0,
  }
);

export const getReviewAccuracy = (stats: DirectionStats): number => {
  if (stats.recentResults.length > 0) {
    return stats.recentResults.reduce<number>((sum, result) => sum + result, 0) / stats.recentResults.length;
  }

  const correct = stats.gotIt ?? 0;
  const total = correct + (stats.missed ?? 0);
  return total > 0 ? correct / total : Number(stats.streak > 0);
};

export const getCorrectStreak = (stats: DirectionStats): number => {
  let recentStreak = 0;
  for (let index = stats.recentResults.length - 1; index >= 0 && stats.recentResults[index] === 1; index -= 1) {
    recentStreak += 1;
  }
  return Math.max(recentStreak, stats.streak, 0);
};

export const getStrengthBucket = (stats: DirectionStats): StrengthBucket => {
  if (stats.reviews === 0) return 'new';
  if (stats.passedPlacement) return 'strong';

  // Kiki JLPT uses the streak until five recent results are available.
  const hasRecentHistory = stats.recentResults.length >= MIN_RECENT_REVIEWS_FOR_STRONG;
  const accuracy = hasRecentHistory ? getReviewAccuracy(stats) : stats.streak > 0 ? 0.7 : 0.35;

  if (accuracy < 0.6 || stats.streak < 0) return 'weak';
  if (accuracy > 0.8 && stats.streak >= 3 && hasRecentHistory) return 'strong';
  return 'improving';
};

export const calculateNextDirectionStats = (
  current: DirectionStats,
  result: ReviewResult,
  reviewedAt: number,
  isPlacement = false,
): DirectionStats => {
  const correct = result === 'gotIt';
  const outcome: 0 | 1 = correct ? 1 : 0;
  const next: DirectionStats = {
    streak: correct ? current.streak + 1 : -1,
    reviews: current.reviews + 1,
    recentResults: [...current.recentResults, outcome].slice(-RECENT_RESULTS_LIMIT),
    ease: correct ? Math.min(3, Math.max(MIN_EASE, current.ease + 0.1)) : Math.max(MIN_EASE, current.ease - 0.2),
    intervalDays: 0,
    lastReviewedAt: reviewedAt,
    dueAt: reviewedAt,
  };

  if (!correct) return next;

  if (isPlacement || current.passedPlacement) next.passedPlacement = true;

  let intervalDays = 1;
  if (current.reviews === 1) {
    intervalDays = 3;
  } else if (current.reviews >= 2) {
    intervalDays = Math.max(4, Math.round(Math.max(1, current.intervalDays) * current.ease));
  }

  return {
    ...next,
    intervalDays,
    dueAt: reviewedAt + intervalDays * DAY_IN_MS,
  };
};
