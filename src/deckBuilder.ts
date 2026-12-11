import { getDirectionStats, getStrengthBucket } from './practiceStats';
import type { CardItem, Direction, StatsMap, StrengthBucket } from './types';

export const shuffleCards = <TCard>(cards: TCard[]): TCard[] => {
  const shuffled = [...cards];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }

  return shuffled;
};

export const pickRandomCard = <TCard>(cards: TCard[]): TCard | null => {
  if (cards.length === 0) return null;
  return cards[Math.floor(Math.random() * cards.length)];
};

export const pickRandomCards = <TCard>(cards: TCard[], count: number): TCard[] => (
  shuffleCards(cards).slice(0, Math.max(0, count))
);

export const buildFullDeckQueue = (cards: CardItem[]): CardItem[] => (
  shuffleCards([...new Map(cards.map(card => [card.id, card])).values()])
);

export const pickExperimentalNewCards = (cards: CardItem[], count: number): CardItem[] => {
  const frequencyCards = cards.filter(card => typeof card.frequency === 'number' && Number.isFinite(card.frequency));
  const nonFrequencyCards = cards.filter(card => typeof card.frequency !== 'number' || !Number.isFinite(card.frequency));
  const selected: CardItem[] = [];

  const removeCardById = (pool: CardItem[], id: string): CardItem[] => pool.filter(card => card.id !== id);

  let remainingFrequencyCards = [...frequencyCards];
  let remainingNonFrequencyCards = [...nonFrequencyCards];

  while (selected.length < count && (remainingFrequencyCards.length > 0 || remainingNonFrequencyCards.length > 0)) {
    const totalRemaining = remainingFrequencyCards.length + remainingNonFrequencyCards.length;
    const shouldPickFrequencyCard = remainingFrequencyCards.length > 0
      && (
        remainingNonFrequencyCards.length === 0
        || Math.random() < remainingFrequencyCards.length / totalRemaining
      );

    if (shouldPickFrequencyCard) {
      const highestFrequency = Math.max(...remainingFrequencyCards.map(card => card.frequency ?? Number.NEGATIVE_INFINITY));
      const highestFrequencyGroup = remainingFrequencyCards.filter(card => card.frequency === highestFrequency);
      const selectedCard = pickRandomCard(highestFrequencyGroup);

      if (!selectedCard) break;

      selected.push(selectedCard);
      remainingFrequencyCards = removeCardById(remainingFrequencyCards, selectedCard.id);
      continue;
    }

    const selectedCard = pickRandomCard(remainingNonFrequencyCards);
    if (!selectedCard) break;

    selected.push(selectedCard);
    remainingNonFrequencyCards = removeCardById(remainingNonFrequencyCards, selectedCard.id);
  }

  return selected;
};

export const buildSessionQueueFromBuckets = (
  buckets: Record<StrengthBucket, CardItem[]>,
  sessionSize = 15,
): CardItem[] => {
  const learningPoolSize = buckets.weak.length + buckets.improving.length + buckets.new.length;
  if (learningPoolSize === 0) return pickRandomCards(buckets.strong, sessionSize);

  // The usual 15-card mix reserves three Strong slots. Smaller scopes with
  // few learning cards stay short so Strong cards don't crowd out practice.
  const strongTarget = Math.min(3, Math.floor(sessionSize / 5), Math.ceil(learningPoolSize / 4), buckets.strong.length);
  const weakTarget = Math.min(buckets.weak.length, sessionSize - strongTarget);
  const improvingTarget = Math.min(buckets.improving.length, sessionSize - strongTarget - weakTarget);
  const newTarget = sessionSize - strongTarget - weakTarget - improvingTarget;

  const selected = [
    ...pickRandomCards(buckets.strong, strongTarget),
    ...pickRandomCards(buckets.weak, weakTarget),
    ...pickRandomCards(buckets.improving, improvingTarget),
    ...(buckets.new.length > 0 && buckets.new.every(card => typeof card.order === 'number')
      ? [...buckets.new].sort((a, b) => a.order! - b.order!).slice(0, newTarget)
      : pickExperimentalNewCards(buckets.new, newTarget)),
  ];

  return shuffleCards(selected);
};

export const buildSessionQueue = (cards: CardItem[], stats: StatsMap, direction: Direction): CardItem[] => {
  const buckets: Record<StrengthBucket, CardItem[]> = { new: [], weak: [], improving: [], strong: [] };
  for (const card of cards) {
    buckets[getStrengthBucket(getDirectionStats(stats, card.id, direction))].push(card);
  }
  return buildSessionQueueFromBuckets(buckets);
};
