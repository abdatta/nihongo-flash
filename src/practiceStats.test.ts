import { describe, expect, it } from 'vitest';
import { DAY_IN_MS } from './appConstants';
import { calculateNextDirectionStats, getDirectionStats, getReviewAccuracy, getStrengthBucket } from './practiceStats';

const fresh = () => getDirectionStats({}, 'card', 'k2r');

describe('practice scoring', () => {
  it('applies the Kiki JLPT streak and strict accuracy thresholds in regular practice', () => {
    const miss = calculateNextDirectionStats(fresh(), 'missed', 0);
    const firstCorrect = calculateNextDirectionStats(miss, 'gotIt', 0);
    const secondCorrect = calculateNextDirectionStats(firstCorrect, 'gotIt', 0);
    const fourthCorrect = [1, 2].reduce(stats => calculateNextDirectionStats(stats, 'gotIt', 0), secondCorrect);
    const fifthCorrect = calculateNextDirectionStats(fourthCorrect, 'gotIt', 0);

    expect(getStrengthBucket(fresh())).toBe('new');
    expect(getStrengthBucket(miss)).toBe('weak');
    expect(getStrengthBucket(firstCorrect)).toBe('weak');
    expect(firstCorrect.dueAt).toBe(3 * DAY_IN_MS);
    expect(getStrengthBucket(secondCorrect)).toBe('improving');
    expect(getReviewAccuracy(fourthCorrect)).toBe(0.8);
    expect(getStrengthBucket(fourthCorrect)).toBe('improving');
    expect(getStrengthBucket(fifthCorrect)).toBe('strong');
  });

  it('promotes a single placement success and returns the card to regular scoring after a miss', () => {
    const placement = calculateNextDirectionStats(fresh(), 'gotIt', 0, true);
    expect(placement).toMatchObject({ reviews: 1, streak: 1, recentResults: [1] });
    expect(getStrengthBucket(placement)).toBe('strong');
    expect(getStrengthBucket(calculateNextDirectionStats(placement, 'gotIt', 0))).toBe('strong');

    const miss = calculateNextDirectionStats(placement, 'missed', 0);
    const retry = calculateNextDirectionStats(miss, 'gotIt', 0);
    expect(getStrengthBucket(miss)).toBe('weak');
    expect(getStrengthBucket(retry)).toBe('weak');
    expect(retry.passedPlacement).toBeUndefined();
    expect(retry.recentResults).toEqual([1, 0, 1]);
  });

  it('distinguishes a first-pass placement success from a missed-deck retry', () => {
    const miss = calculateNextDirectionStats(fresh(), 'missed', 0, true);
    const retry = calculateNextDirectionStats(miss, 'gotIt', 0);
    expect(miss.passedPlacement).toBeUndefined();
    expect(retry.passedPlacement).toBeUndefined();
    expect(getStrengthBucket(retry)).toBe('weak');
    expect(getStrengthBucket(calculateNextDirectionStats(miss, 'gotIt', 0, true))).toBe('strong');
  });
});
