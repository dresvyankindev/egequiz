import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = resolve(__dirname, '../../data');
export const RAW_DIR = resolve(DATA_DIR, 'raw');
export const EXERCISES_DIR = resolve(DATA_DIR, 'exercises');
export const REVIEW_DIR = resolve(DATA_DIR, 'review');

export const SHARED_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export type FipiInputKind = 'text' | 'radio' | 'checkbox' | 'select';

export interface FipiQuestionMeta {
  projId: string;
  qid: string;
  guid?: string;
  csrfToken?: string;
  inputKind: FipiInputKind;
  qkind?: string;
  optionCount?: number;
  rawOptions?: string[];
  selectLabels?: string[];
  groupId?: string;
  hasSharedPassage?: boolean;
}

export interface RawExercise {
  sourceId: string;
  subjectSlug: string;
  source: 'fipi' | 'kege';
  categoryNumber: number | null;
  kesTopics: string[];
  rawHtml: string;
  plainText: string;
  imageFiles: string[];
  attachmentFiles: string[];
  knownAnswers: string[] | null;
  difficulty?: ReadyExercise['difficulty'];
  fipiMeta?: FipiQuestionMeta;
}

export const ReadyExerciseSchema = z.object({
  sourceId: z.string().min(3),
  subjectSlug: z.string().min(1),
  categoryNumber: z.number().int().positive(),
  type: z.enum(['SHORT_ANSWER', 'SINGLE_CHOICE', 'MULTIPLE_CHOICE']),
  content: z.string().min(5),
  imageFile: z.string().nullable().default(null),
  imageFiles: z.array(z.string().min(1)).default([]),
  attachmentFiles: z.array(z.string()).default([]),
  acceptedAnswers: z.array(z.string().min(1)).min(1),
  options: z
    .array(
      z.object({
        text: z.string().min(1),
        isCorrect: z.boolean(),
      }),
    )
    .default([]),
  explanation: z.string().nullable().default(null),
  difficulty: z.enum(['EASY', 'AVERAGE', 'HARD', 'EXTREME']).default('AVERAGE'),
  verified: z.boolean().default(false),
});

export type ReadyExercise = z.infer<typeof ReadyExerciseSchema>;

export interface ReviewExercise {
  sourceId: string;
  subjectSlug: string;
  reason: string;
  plainText: string;
  imageFiles: string[];
  triedAnswers: string[];
  lastCategoryNumber: number | null;
  lastExplanation: string | null;
}

export function getExerciseImageFiles(
  item: Pick<ReadyExercise, 'imageFile' | 'imageFiles'>,
): string[] {
  if (item.imageFiles && item.imageFiles.length > 0) {
    return item.imageFiles;
  }
  return item.imageFile ? [item.imageFile] : [];
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function writeJsonFile(filePath: string, data: unknown): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  renameSync(tmpPath, filePath);
}

export function readJsonFile<T>(filePath: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback;
  return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
}

export function parseCliArgs(argv: string[]): Record<string, string | boolean> {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    if (!raw.startsWith('--')) continue;
    const eq = raw.indexOf('=');
    if (eq !== -1) {
      args[raw.slice(2, eq)] = raw.slice(eq + 1);
      continue;
    }
    const key = raw.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      args[key] = next;
      i++;
    } else {
      args[key] = true;
    }
  }
  return args;
}

export const SUBJECT_TIME_MULTIPLIER: Record<string, number> = {
  russian: 1.0,
  geography: 1.1,
  social: 1.15,
  history: 1.15,
  biology: 1.15,
  'math-base': 1.25,
  chemistry: 1.35,
  physics: 1.4,
  'math-prof': 1.45,
  informatics: 1.6,
};

const DIFFICULTY_MULTIPLIER: Record<ReadyExercise['difficulty'], number> = {
  EASY: 1.0,
  AVERAGE: 1.2,
  HARD: 1.45,
  EXTREME: 1.7,
};

const NICE_TIMERS = [45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 420];

export function calculateTimeLimitSec(params: {
  subjectSlug?: string;
  baseTimeSec: number;
  difficulty: ReadyExercise['difficulty'];
  content: string;
  hasImage: boolean;
  hasAttachments: boolean;
}): number {
  const words = params.content.trim().split(/\s+/).filter(Boolean).length;
  const subjectMultiplier = params.subjectSlug
    ? (SUBJECT_TIME_MULTIPLIER[params.subjectSlug] ?? 1.2)
    : 1.0;

  let seconds =
    params.baseTimeSec *
    subjectMultiplier *
    DIFFICULTY_MULTIPLIER[params.difficulty];

  if (words > 50) seconds += 15;
  if (words > 180) seconds += 30;
  if (params.hasImage) seconds += 15;
  if (params.hasAttachments) seconds += 180;

  let best = NICE_TIMERS[0];
  let minDiff = Math.abs(seconds - best);
  for (const candidate of NICE_TIMERS) {
    const diff = Math.abs(seconds - candidate);
    if (diff < minDiff) {
      minDiff = diff;
      best = candidate;
    }
  }
  return best;
}

function permuteChars(chars: string[]): string[] {
  if (chars.length <= 1) return [chars.join('')];
  const out: string[] = [];
  const used = Array.from({ length: chars.length }, () => false);
  const current: string[] = [];

  function backtrack() {
    if (current.length === chars.length) {
      out.push(current.join(''));
      return;
    }
    const seenAtDepth = new Set<string>();
    for (let i = 0; i < chars.length; i++) {
      if (used[i] || seenAtDepth.has(chars[i])) continue;
      seenAtDepth.add(chars[i]);
      used[i] = true;
      current.push(chars[i]);
      backtrack();
      current.pop();
      used[i] = false;
    }
  }

  backtrack();
  return out;
}

export function normalizeKegeKey(rawKey: string): string {
  return rawKey
    .replace(/\r\n/g, '\n')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildAcceptedAnswers(
  rawAnswer: string,
  options?: { unorderedDigits?: boolean },
): string[] {
  let cleaned = rawAnswer
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .trim()
    .replace(/\s+/g, ' ');
  if (!cleaned) return [];

  if (options?.unorderedDigits) {
    const digitsOnly = cleaned.replace(/[\s,;]+/g, '');
    if (/^[1-9]{2,5}$/.test(digitsOnly)) {
      const sorted = digitsOnly.split('').sort();
      const canonical = sorted.join('');
      const uniqueCount = new Set(sorted).size;
      if (uniqueCount === sorted.length && sorted.length <= 5) {
        return [canonical, ...permuteChars(sorted).filter((p) => p !== canonical)];
      }
      return [canonical];
    }
  }

  const set = new Set<string>([cleaned]);

  if (/^-?\d+[.,]\d+$/.test(cleaned)) {
    const withComma = cleaned.replace('.', ',');
    const withDot = cleaned.replace(',', '.');
    set.clear();
    set.add(withComma);
    set.add(withDot);
  }

  return [...set];
}

export function sanitizeMarkdownContent(md: string): string {
  return md
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function validateMarkdownQuality(md: string): string[] {
  const issues: string[] = [];
  if (md.includes('\uFFFD')) {
    issues.push('содержит символ битой кодировки (\\uFFFD)');
  }
  if (/@@KEGE_TABLE_\d+@@/.test(md)) {
    issues.push('остался нераскрытый плейсхолдер таблицы');
  }
  if (/!\[[^\]]*\]\([^)]*\)/.test(md)) {
    issues.push('содержит markdown-ссылку на картинку');
  }
  if (/<\/?(?:table|tr|td|th|div|span|p|br|sup|sub|img|m:math)\b/i.test(md)) {
    issues.push('содержит необработанные HTML/MathML-теги');
  }

  const withoutCode = md
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]+`/g, '');
  const withoutDisplayMath = withoutCode.replace(/\$\$[\s\S]*?\$\$/g, '');
  const singleDollars = (withoutDisplayMath.match(/(?<!\\)\$/g) ?? []).length;
  if (singleDollars % 2 !== 0) {
    issues.push('непарное количество символов $ (сломана LaTeX-формула)');
  }

  return issues;
}
