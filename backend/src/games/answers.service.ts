const WRONG_ANSWER_PENALTY = 0.7;

export function calculatePoints(
  answerTimeMs: number,
  totalTimeMs: number,
  wrongTries = 0,
  maxPoints = 100,
): number {
  const safeTotal = Math.max(1, totalTimeMs);

  const remainingRatio = Math.max(0, Math.min(1, 1 - answerTimeMs / safeTotal));

  const baseScore = maxPoints * (0.5 + 0.5 * remainingRatio);
  const penalized = baseScore * WRONG_ANSWER_PENALTY ** Math.max(0, wrongTries);

  return Math.max(1, Math.round(penalized));
}

function normalizeShortAnswer(raw: string): string {
  let s = raw
    .trim()
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ');

  if (/^-?\d+[.,]\d+$/.test(s)) {
    s = s.replace(',', '.').replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
    if (s === '-0') s = '0';
  }

  return s;
}

export function checkShortAnswer(
  userAnswer: string,
  acceptedAnswers: string[],
): boolean {
  const normalized = normalizeShortAnswer(userAnswer);
  if (!normalized) return false;

  return acceptedAnswers.some(
    (accepted) => normalizeShortAnswer(accepted) === normalized,
  );
}