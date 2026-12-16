export const USERNAME_MIN = 4;
export const USERNAME_MAX = 16;
export const USERNAME_PATTERN = /^[a-zA-Z0-9]+(?:[-_][a-zA-Z0-9]+)?$/;
export const USERNAME_RULES_MESSAGE =
  'Латиница и цифры, допускается один "-" или "_" (не в начале и не в конце).';

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}
