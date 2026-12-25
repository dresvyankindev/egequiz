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
    s = s
      .replace(',', '.')
      .replace(/(\.\d*?[1-9])0+$/, '$1')
      .replace(/\.0+$/, '');
    if (s === '-0') s = '0';
  }

  return s;
}

function tryCompactSingleDigits(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\d(?:[\s,;]+\d)+$/.test(trimmed)) return null;
  return trimmed.replace(/[\s,;]+/g, '');
}

function tryNormalizeNumberTuple(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/[\u2212\u2013\u2014]/g, '-');
  if (!/^-?\d+(?:[\s,;]+-?\d+)+$/.test(trimmed)) return null;
  return trimmed.split(/[\s,;]+/).join(' ');
}

export function checkShortAnswer(
  userAnswer: string,
  acceptedAnswers: string[],
): boolean {
  const normalized = normalizeShortAnswer(userAnswer);
  if (!normalized) return false;

  const normalizedAccepted = acceptedAnswers.map(normalizeShortAnswer);
  if (normalizedAccepted.includes(normalized)) {
    return true;
  }

  const hasDecimalAccepted = acceptedAnswers.some((a) =>
    /^-?\d+[.,]\d+$/.test(a.trim()),
  );

  if (!hasDecimalAccepted) {
    const compactedUserDigits = tryCompactSingleDigits(userAnswer);
    if (compactedUserDigits) {
      const matchedDigits = normalizedAccepted.some(
        (acc) => /^\d{2,}$/.test(acc) && acc === compactedUserDigits,
      );
      if (matchedDigits) return true;
    }

    const userTuple = tryNormalizeNumberTuple(userAnswer);
    if (userTuple) {
      const matchedTuple = normalizedAccepted.some(
        (acc) => /^-?\d+(?: -?\d+)+$/.test(acc) && acc === userTuple,
      );
      if (matchedTuple) return true;
    }
  }

  return false;
}
