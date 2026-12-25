import { checkShortAnswer } from './answers.service.js';

describe('checkShortAnswer', () => {
  it('matches decimals regardless of comma/dot and trailing zeros', () => {
    expect(checkShortAnswer('0,25', ['0,25', '0.25'])).toBe(true);
    expect(checkShortAnswer('0.250', ['0,25'])).toBe(true);
    expect(checkShortAnswer('-0,0', ['0'])).toBe(true);
    expect(checkShortAnswer('25', ['2,5', '2.5'])).toBe(false);
    expect(checkShortAnswer('2 5', ['2,5', '2.5'])).toBe(false);
  });

  it('ignores spaces and commas between single digits for digit-sequence answers', () => {
    expect(checkShortAnswer('2 3 4', ['234', '243', '324', '342', '423', '432'])).toBe(true);
    expect(checkShortAnswer('4, 2, 3', ['234', '243', '324', '342', '423', '432'])).toBe(true);
    expect(checkShortAnswer('2,3', ['23', '32'])).toBe(true);
    expect(checkShortAnswer('2; 1; 3; 4', ['2134'])).toBe(true);
    expect(checkShortAnswer('1 2 3 4', ['2134'])).toBe(false);
  });

  it('matches space-separated number tuples (KEGE 26/27) with comma/semicolon separators', () => {
    expect(checkShortAnswer('7040 52204', ['7040 52204'])).toBe(true);
    expect(checkShortAnswer('7040, 52204', ['7040 52204'])).toBe(true);
    expect(checkShortAnswer('7040; 52204', ['7040 52204'])).toBe(true);
    expect(checkShortAnswer('52204 7040', ['7040 52204'])).toBe(false);
  });

  it('normalizes Russian yo/e, case, and unicode minus', () => {
    expect(checkShortAnswer('Ёжик', ['ежик'])).toBe(true);
    expect(checkShortAnswer('−12,5', ['-12,5'])).toBe(true);
  });
});
