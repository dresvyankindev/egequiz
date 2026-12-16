import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = resolve(__dirname, '../../data');
export const RAW_DIR = resolve(DATA_DIR, 'raw');
export const EXERCISES_DIR = resolve(DATA_DIR, 'exercises');
export const REVIEW_DIR = resolve(DATA_DIR, 'review');

export interface FipiQuestionMeta {
  projId: string;
  qid: string;
  guid?: string;
  inputKind: 'text' | 'radio' | 'checkbox';
  rawOptions?: string[];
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
  fipiMeta?: FipiQuestionMeta;
}

export const ReadyExerciseSchema = z.object({
  sourceId: z.string().min(3),
  subjectSlug: z.string().min(1),
  categoryNumber: z.number().int().positive(),
  type: z.enum(['SHORT_ANSWER', 'SINGLE_CHOICE', 'MULTIPLE_CHOICE']),
  content: z.string().min(5),
  imageFile: z.string().nullable().default(null),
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

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function writeJsonFile(filePath: string, data: unknown): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export function readJsonFile<T>(filePath: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback;
  return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
}

export function parseCliArgs(argv: string[]): Record<string, string | boolean> {
  const args: Record<string, string | boolean> = {};
  for (const raw of argv) {
    if (!raw.startsWith('--')) continue;
    const eq = raw.indexOf('=');
    if (eq === -1) {
      args[raw.slice(2)] = true;
    } else {
      args[raw.slice(2, eq)] = raw.slice(eq + 1);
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

export function buildAcceptedAnswers(rawAnswer: string): string[] {
  const cleaned = rawAnswer.trim().replace(/\s+/g, ' ');
  if (!cleaned) return [];

  const set = new Set<string>([cleaned]);

  if (/^-?\d+[.,]\d+$/.test(cleaned)) {
    set.add(cleaned.replace(',', '.'));
    set.add(cleaned.replace('.', ','));
  }

  return [...set];
}
