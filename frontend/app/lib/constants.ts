export const ROOM_CODE_ALPHABET = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ';
export const ROOM_CODE_PATTERN = `^[${ROOM_CODE_ALPHABET}${ROOM_CODE_ALPHABET.toLowerCase()}]+$`;
export const apiUrl =
  process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || 'http://localhost:3001';
export const serverApiUrl =
  process.env.INTERNAL_API_URL || apiUrl;
