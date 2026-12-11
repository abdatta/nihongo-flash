import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildSessionQueueFromBuckets,
  buildSessionQueue,
  buildFullDeckQueue,
  pickExperimentalNewCards,
} from './deckBuilder';
import { calculateNextDirectionStats, getDirectionStats } from './practiceStats';
import type { CardItem } from './types';

const makeCard = (id: string, frequency?: number): CardItem => ({
  id,
  char: id,
  romaji: id,
  type: 'hiragana',
  ...(typeof frequency === 'number' ? { frequency } : {}),
});

describe('pickExperimentalNewCards', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('picks the highest-frequency card first when frequency-backed cards win the weighted choice', () => {
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.6);

    const cards = [
      makeCard('freq-low', 10),
      makeCard('freq-high', 100),
      makeCard('custom'),
    ];

    const selected = pickExperimentalNewCards(cards, 1);

    expect(selected.map(card => card.id)).toEqual(['freq-high']);
  });

  it('randomizes ties among cards with the same highest frequency', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.9);

    const cards = [
      makeCard('freq-a', 100),
      makeCard('freq-b', 100),
      makeCard('freq-c', 50),
    ];

    const selected = pickExperimentalNewCards(cards, 1);

    expect(selected.map(card => card.id)).toEqual(['freq-b']);
  });

  it('uses weighted random selection between frequency-backed and non-frequency pools', () => {
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0.9)
      .mockReturnValueOnce(0.4);

    const cards = [
      ...Array.from({ length: 85 }, (_, index) => makeCard(`freq-${index}`, 100 - index)),
      ...Array.from({ length: 15 }, (_, index) => makeCard(`custom-${index}`)),
    ];

    const selected = pickExperimentalNewCards(cards, 1);

    expect(selected[0]?.id).toBe('custom-6');
  });

  it('falls back to random selection when only non-frequency cards are available', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.75);

    const cards = [makeCard('custom-a'), makeCard('custom-b'), makeCard('custom-c')];

    const selected = pickExperimentalNewCards(cards, 1);

    expect(selected.map(card => card.id)).toEqual(['custom-c']);
  });

  it('never selects the same new card twice', () => {
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.1);

    const cards = [
      makeCard('freq-a', 100),
      makeCard('freq-b', 90),
      makeCard('custom-a'),
    ];

    const selected = pickExperimentalNewCards(cards, 3);

    expect(new Set(selected.map(card => card.id)).size).toBe(selected.length);
    expect(selected).toHaveLength(3);
  });
});

describe('buildSessionQueueFromBuckets', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses frequency-aware picking only for new cards and keeps the session size bounded', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);

    const queue = buildSessionQueueFromBuckets({
      strong: [makeCard('strong-1'), makeCard('strong-2')],
      weak: [makeCard('weak-1')],
      improving: [makeCard('improving-1'), makeCard('improving-2')],
      new: [makeCard('new-low', 1), makeCard('new-high', 10), makeCard('new-custom')],
    }, 5);

    expect(queue).toHaveLength(5);
    expect(queue.some(card => card.id === 'new-high')).toBe(true);
    expect(queue.some(card => card.id === 'new-low')).toBe(false);
  });

  it('introduces textbook material in book order instead of corpus-frequency order', () => {
    const queue = buildSessionQueueFromBuckets({
      strong: [], weak: [], improving: [],
      new: [
        { ...makeCard('later', 1000), order: 2 },
        { ...makeCard('first', 1), order: 0 },
        { ...makeCard('second', 10), order: 1 },
      ],
    }, 2);
    expect(queue.map(card => card.id).sort()).toEqual(['first', 'second']);
  });
});

describe('regular sessions after a full run', () => {
  it('uses the Kiki JLPT mix when at least 12 cards still need practice', () => {
    const queue = buildSessionQueueFromBuckets({
      strong: Array.from({ length: 20 }, (_, index) => makeCard(`strong-${index}`)),
      weak: Array.from({ length: 10 }, (_, index) => makeCard(`weak-${index}`)),
      improving: Array.from({ length: 4 }, (_, index) => makeCard(`improving-${index}`)),
      new: [makeCard('new')],
    });

    expect(queue).toHaveLength(15);
    expect(queue.filter(card => card.id.startsWith('strong-'))).toHaveLength(3);
    expect(queue.filter(card => card.id.startsWith('weak-'))).toHaveLength(10);
    expect(queue.filter(card => card.id.startsWith('improving-'))).toHaveLength(2);
  });

  it('prioritizes misses in short filtered scopes and keeps directions independent', () => {
    const cards = Array.from({ length: 10 }, (_, index) => makeCard(`card-${index}`));
    const stats = Object.fromEntries(cards.map((card, index) => [
      card.id,
      { k2r: calculateNextDirectionStats(getDirectionStats({}, card.id, 'k2r'), index < 6 ? 'gotIt' : 'missed', 0, true) },
    ]));

    const recognize = buildSessionQueue(cards, stats, 'k2r');
    expect(recognize).toHaveLength(5);
    expect(recognize).toEqual(expect.arrayContaining(cards.slice(6)));
    expect(buildSessionQueue(cards, stats, 'r2k')).toHaveLength(10);
    expect(buildSessionQueue(cards.slice(0, 6), stats, 'k2r')).toHaveLength(6);
  });
});

describe('full deck queues', () => {
  it('includes every selected item exactly once, including decks larger than 15', () => {
    const cards = Array.from({ length: 93 }, (_, index) => makeCard(`card-${index}`));
    const originalIds = cards.map(card => card.id);
    const queue = buildFullDeckQueue([...cards, cards[0]]);
    expect(queue).toHaveLength(93);
    expect(new Set(queue.map(card => card.id))).toEqual(new Set(originalIds));
    expect(cards.map(card => card.id)).toEqual(originalIds);
  });
});
