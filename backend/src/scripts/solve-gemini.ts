/*
 * Запуск (из backend/):
 *   npm run solve:ai -- --subject=math-prof --per-number=3
 *   npm run solve:ai -- --subject=russian --per-number=5 --limit=30 --delay=1500
 *   npm run solve:ai -- --subject=math-prof --model=gemini-3.8-flash --no-verify
 *
 * Env (.env): AI_API_KEY, AI_BASE_URL, AI_MODEL, AI_FALLBACK_MODEL (опц.)
 */

import 'dotenv/config';
import OpenAI from 'openai';
import type {
  ChatCompletionContentPart,
  ChatCompletionCreateParamsNonStreaming,
} from 'openai/resources/chat/completions';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { z } from 'zod';
import { findSubjectInCatalog, type SubjectSeed } from './catalog.js';
import { FipiOracle } from './fipi-parse.js';
import {
  DATA_DIR,
  EXERCISES_DIR,
  RAW_DIR,
  REVIEW_DIR,
  type RawExercise,
  type ReadyExercise,
  type ReviewExercise,
  buildAcceptedAnswers,
  parseCliArgs,
  readJsonFile,
  sleep,
  writeJsonFile,
} from './types.js';

const SolveResultSchema = z.object({
  categoryNumber: z.coerce.number().int().positive(),
  contentMarkdown: z.string().min(5),
  answer: z.coerce.string(),
  explanation: z.string().default(''),
  difficulty: z.enum(['EASY', 'AVERAGE', 'HARD', 'EXTREME']).catch('AVERAGE'),
  canBeSolvedInQuiz: z.boolean().default(true),
});

type SolveResult = z.infer<typeof SolveResultSchema>;

type ResponseFormatMode = 'json_schema' | 'json_object' | 'text';
type ReasoningEffort = 'low' | 'medium' | 'high';

const SOLVE_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    categoryNumber: {
      type: 'integer',
      description:
        'Номер задания КИМ ЕГЭ из переданного списка категорий предмета.',
    },
    contentMarkdown: {
      type: 'string',
      description:
        'Чистый текст условия задания в Markdown + LaTeX ($...$ для формул в строке, $$...$$ для формул на отдельной строке). Без мусора HTML и без самого ответа.',
    },
    answer: {
      type: 'string',
      description:
        'Точный краткий ответ строго в формате бланка ЕГЭ: десятичная дробь через запятую (0,25), без единиц измерения, слова слитно без пробелов.',
    },
    explanation: {
      type: 'string',
      description:
        'Краткое понятное объяснение решения в 2-4 шага на русском языке (Markdown + LaTeX).',
    },
    difficulty: {
      type: 'string',
      enum: ['EASY', 'AVERAGE', 'HARD', 'EXTREME'],
      description: 'Оценка сложности задания для ученика 11 класса.',
    },
    canBeSolvedInQuiz: {
      type: 'boolean',
      description:
        'true, если задание 1-й части имеет однозначный краткий ответ и не требует отсутствующего аудио/видео/текста.',
    },
  },
  required: [
    'categoryNumber',
    'contentMarkdown',
    'answer',
    'explanation',
    'difficulty',
    'canBeSolvedInQuiz',
  ],
} as const;

const SYSTEM_PROMPT = [
  'Ты — опытный эксперт ЕГЭ и методист.',
  'Отвечай СТРОГО валидным JSON-объектом без пояснений до или после JSON и без markdown-обёртки.',
  'Поля JSON: categoryNumber (integer), contentMarkdown (string), answer (string), explanation (string), difficulty ("EASY" | "AVERAGE" | "HARD" | "EXTREME"), canBeSolvedInQuiz (boolean).',
].join(' ');

function mimeFromExt(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'image/jpeg';
}

function parseAndValidateResult(rawText: string): SolveResult {
  let cleaned = rawText.trim();

  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    cleaned = fenced[1].trim();
  }

  if (!cleaned.startsWith('{')) {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      cleaned = cleaned.slice(start, end + 1);
    }
  }

  const parsed: unknown = JSON.parse(cleaned);
  return SolveResultSchema.parse(parsed);
}

function buildPrompt(
  subject: SubjectSeed,
  raw: RawExercise,
  retryHint?: { wrongAnswer: string },
): string {
  const categoriesList = subject.categories
    .map((c) => `- №${c.number}: ${c.name}`)
    .join('\n');

  const lines: string[] = [
    `Предмет ЕГЭ: «${subject.name}».`,
    'Тебе дано сырое задание из банка ЕГЭ (возможно, с прикреплённым изображением чертежа/графика/таблицы).',
    '',
    'Твоя задача:',
    '1. Определить точный номер задания КИМ (`categoryNumber`) СТРОГО из списка ниже.',
    '2. Аккуратно перевести условие в чистый Markdown + LaTeX (формулы оборачивай в `$...$`, степени/дроби/корни пиши через LaTeX).',
    '3. Если задание требует отсутствующий текст/аудио или является 2-й частью с развёрнутым ответом — поставь `canBeSolvedInQuiz: false`.',
    '4. Найти точный краткий ответ СТРОГО в формате бланка ЕГЭ:',
    '   - десятичные дроби через запятую (например `0,5`, `-12,25`), без единиц измерения (`м/с`, `°`, `%`, `руб`);',
    '   - последовательности цифр слитно без пробелов и запятых (например `134` или `2134`);',
    '   - слова в нужной форме слитно без пробелов, строчными буквами.',
    '5. Написать понятный краткий разбор решения (2–4 шага) в `explanation`.',
    '6. Вернуть СТРОГО JSON с полями: `categoryNumber`, `contentMarkdown`, `answer`, `explanation`, `difficulty` (`EASY`|`AVERAGE`|`HARD`|`EXTREME`), `canBeSolvedInQuiz`.',
    '',
    'Список допустимых номеров КИМ для этого предмета:',
    categoriesList,
  ];

  if (raw.categoryNumber !== null) {
    lines.push(
      '',
      `Номер КИМ уже известен из источника: №${raw.categoryNumber}. Используй его.`,
    );
  }

  if (raw.kesTopics.length > 0) {
    lines.push('', `Разделы КЭС из карточки ФИПИ: ${raw.kesTopics.join(' | ')}`);
  }

  if (raw.knownAnswers && raw.knownAnswers.length > 0) {
    lines.push(
      '',
      `ПРАВИЛЬНЫЙ ОТВЕТ УЖЕ ИЗВЕСТЕН ИЗ ИСТОЧНИКА: "${raw.knownAnswers[0]}".`,
      'НЕ меняй ответ — верни именно его в поле `answer` и напиши под него чёткое объяснение.',
    );
  }

  if (retryHint) {
    lines.push(
      '',
      `ВАЖНО! Прошлая попытка дала ответ "${retryHint.wrongAnswer}", и сервер ФИПИ ответил «НЕВЕРНО».`,
      'Внимательно перепроверь вычисления, знаки, условие вопроса (что именно просят найти!) и формат записи для бланка ЕГЭ.',
    );
  }

  const sanitizedRawHtml = raw.rawHtml.replace(
    /data:image\/[^"'\s>]+/gi,
    '[inline-image]',
  );

  lines.push(
    '',
    '--- СЫРОЙ ТЕКСТ ЗАДАНИЯ ---',
    raw.plainText,
    '',
    '--- СЫРОЙ HTML (для точных степеней, индексов и таблиц) ---',
    sanitizedRawHtml.slice(0, 6000),
  );

  return lines.join('\n');
}

interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  callsPrimary: number;
  callsFallback: number;
}

interface SolverState {
  formatMode: ResponseFormatMode;
  allowReasoningEffort: boolean;
}

async function callOpenAiCompatibleWithRetry(
  client: OpenAI,
  model: string,
  prompt: string,
  imageRelPaths: string[],
  solverState: SolverState,
  options: {
    attachImages: boolean;
    reasoningEffort?: ReasoningEffort;
  },
): Promise<{ data: SolveResult; inputTokens: number; outputTokens: number }> {
  const userContent: ChatCompletionContentPart[] = [
    { type: 'text', text: prompt },
  ];

  if (options.attachImages) {
    for (const rel of imageRelPaths.slice(0, 2)) {
      const absPath = resolve(DATA_DIR, rel);
      if (!existsSync(absPath)) continue;
      const ext = extname(absPath).toLowerCase();
      if (ext === '.svg') continue;

      const base64 = readFileSync(absPath).toString('base64');
      userContent.push({
        type: 'image_url',
        image_url: {
          url: `data:${mimeFromExt(absPath)};base64,${base64}`,
        },
      });
    }
  }

  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const requestBody: ChatCompletionCreateParamsNonStreaming = {
        model,
        temperature: 0.1,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content:
              userContent.length === 1 ? prompt : userContent,
          },
        ],
      };

      if (solverState.formatMode === 'json_schema') {
        requestBody.response_format = {
          type: 'json_schema',
          json_schema: {
            name: 'ege_solve_result',
            strict: true,
            schema: SOLVE_JSON_SCHEMA,
          },
        };
      } else if (solverState.formatMode === 'json_object') {
        requestBody.response_format = { type: 'json_object' };
      }

      if (options.reasoningEffort && solverState.allowReasoningEffort) {
        requestBody.reasoning_effort = options.reasoningEffort;
      }

      const response = await client.chat.completions.create(requestBody);
      const rawText = response.choices[0]?.message?.content?.trim();
      if (!rawText) throw new Error('Модель вернула пустой ответ');

      const data = parseAndValidateResult(rawText);
      const inputTokens = response.usage?.prompt_tokens ?? 0;
      const outputTokens = response.usage?.completion_tokens ?? 0;

      return { data, inputTokens, outputTokens };
    } catch (err) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : undefined;
      const msg = err instanceof Error ? err.message : String(err);
      const lower = msg.toLowerCase();

      if (
        status === 402 ||
        lower.includes('insufficient_quota') ||
        lower.includes('insufficient balance') ||
        lower.includes('not enough credits') ||
        (status === 429 && (lower.includes('perday') || lower.includes('daily')))
      ) {
        throw new Error('QUOTA_OR_BALANCE_EXCEEDED');
      }

      if (
        (status === 400 || status === 422) &&
        solverState.allowReasoningEffort &&
        options.reasoningEffort &&
        lower.includes('reasoning')
      ) {
        console.warn(
          '  ℹ Прокси/модель не поддерживает reasoning_effort — отключаем этот параметр.',
        );
        solverState.allowReasoningEffort = false;
        continue;
      }

      if (
        (status === 400 || status === 422) &&
        (lower.includes('response_format') ||
          lower.includes('json_schema') ||
          lower.includes('structured') ||
          lower.includes('schema'))
      ) {
        if (solverState.formatMode === 'json_schema') {
          console.warn(
            '  ℹ Прокси/модель не поддерживает json_schema — переключаемся на json_object.',
          );
          solverState.formatMode = 'json_object';
          continue;
        }
        if (solverState.formatMode === 'json_object') {
          console.warn(
            '  ℹ Прокси/модель не поддерживает json_object — переключаемся на обычный текст + парсинг JSON.',
          );
          solverState.formatMode = 'text';
          continue;
        }
      }

      const isTransient =
        status === 429 ||
        status === 500 ||
        status === 502 ||
        status === 503 ||
        status === 504 ||
        lower.includes('429') ||
        lower.includes('rate limit') ||
        lower.includes('timeout') ||
        lower.includes('econnreset');

      if (isTransient && attempt < maxAttempts) {
        const waitSec = attempt * 10;
        console.warn(
          `  ⏳ Временная ошибка/лимит API (попытка ${attempt}/${maxAttempts}, status=${status ?? '?'}). Ждём ${waitSec}с...`,
        );
        await sleep(waitSec * 1000);
        continue;
      }

      throw err;
    }
  }

  throw new Error('Не удалось получить ответ от API после нескольких попыток');
}

function orderRoundRobinByKes(items: RawExercise[]): RawExercise[] {
  const buckets = new Map<string, RawExercise[]>();
  for (const item of items) {
    const key = item.kesTopics[0] ?? '__unknown__';
    const list = buckets.get(key) ?? [];
    list.push(item);
    buckets.set(key, list);
  }

  const ordered: RawExercise[] = [];
  const queues = [...buckets.values()];
  let hasMore = true;
  let round = 0;

  while (hasMore) {
    hasMore = false;
    for (const q of queues) {
      if (round < q.length) {
        ordered.push(q[round]);
        hasMore = true;
      }
    }
    round++;
  }
  return ordered;
}

function parseReasoningEffort(raw: unknown): ReasoningEffort | undefined {
  if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  return undefined;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const subjectSlug = typeof args.subject === 'string' ? args.subject : null;
  const perNumber = Number(args['per-number'] ?? 5);
  const maxTotal = Number(args.limit ?? 100);
  const delayMs = Number(args.delay ?? 2000);
  const verifyWithFipi = args['no-verify'] !== true;
  const attachImages = args['no-images'] !== true;

  const apiKey =
    process.env.AI_API_KEY?.trim() ||
    process.env.OPENAI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim();

  const baseURL =
    (typeof args['base-url'] === 'string' ? args['base-url'].trim() : '') ||
    process.env.AI_BASE_URL?.trim() ||
    process.env.OPENAI_BASE_URL?.trim() ||
    process.env.GEMINI_BASE_URL?.trim() ||
    undefined;

  const model =
    (typeof args.model === 'string' ? args.model.trim() : '') ||
    process.env.AI_MODEL?.trim() ||
    process.env.OPENAI_MODEL?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    'gemini-3.8-flash';

  const fallbackModel =
    (typeof args['fallback-model'] === 'string'
      ? args['fallback-model'].trim()
      : '') ||
    process.env.AI_FALLBACK_MODEL?.trim() ||
    process.env.OPENAI_FALLBACK_MODEL?.trim() ||
    process.env.GEMINI_FALLBACK_MODEL?.trim() ||
    model;

  const primaryReasoning = parseReasoningEffort(
    args.reasoning ?? process.env.AI_REASONING_EFFORT?.trim(),
  );
  const fallbackReasoning: ReasoningEffort | undefined =
    primaryReasoning === 'low' ? 'high' : primaryReasoning;

  const initialFormatMode: ResponseFormatMode =
    args['json-mode'] === 'object'
      ? 'json_object'
      : args['json-mode'] === 'text'
        ? 'text'
        : 'json_schema';

  if (!subjectSlug) {
    console.log('Укажи предмет через --subject=<slug>! Пример:');
    console.log('  npm run solve:ai -- --subject=math-prof --per-number=3');
    process.exit(1);
  }

  if (!apiKey) {
    console.error(
      'Не найден API-ключ в backend/.env!\n' +
        'Добавь в backend/.env:\n' +
        '  AI_API_KEY=sk-...\n' +
        '  AI_BASE_URL=https://твой-провайдер/v1\n' +
        '  AI_MODEL=gemini-3.8-flash',
    );
    process.exit(1);
  }

  const subject = findSubjectInCatalog(subjectSlug);
  if (!subject) {
    console.error(`Предмет "${subjectSlug}" не найден в catalog.ts.`);
    process.exit(1);
  }

  const rawFile = resolve(RAW_DIR, `${subject.slug}.json`);
  const readyFile = resolve(EXERCISES_DIR, `${subject.slug}.json`);
  const reviewFile = resolve(REVIEW_DIR, `${subject.slug}.json`);

  const rawList = readJsonFile<RawExercise[]>(rawFile, []);
  if (rawList.length === 0) {
    console.error(
      `Файл ${rawFile} пуст или не существует. Сначала запусти parse:fipi (или parse:kege).`,
    );
    process.exit(1);
  }

  const readyList = readJsonFile<ReadyExercise[]>(readyFile, []);
  const reviewList = readJsonFile<ReviewExercise[]>(reviewFile, []);

  const readyById = new Map(readyList.map((e) => [e.sourceId, e]));
  const reviewById = new Map(reviewList.map((e) => [e.sourceId, e]));
  const validNumbers = new Set(subject.categories.map((c) => c.number));

  const countByNumber = new Map<number, number>();
  for (const item of readyList) {
    countByNumber.set(
      item.categoryNumber,
      (countByNumber.get(item.categoryNumber) ?? 0) + 1,
    );
  }

  const client = new OpenAI({
    apiKey,
    ...(baseURL ? { baseURL } : {}),
    timeout: 60_000,
    maxRetries: 0,
  });

  const solverState: SolverState = {
    formatMode: initialFormatMode,
    allowReasoningEffort: primaryReasoning !== undefined,
  };

  const oracle = new FipiOracle();

  console.log(
    `=== AI Solver (OpenAI-compatible) | URL: ${baseURL ?? 'https://api.openai.com/v1'} ===`,
  );
  console.log(
    `Модель: ${model}${fallbackModel !== model ? ` → fallback: ${fallbackModel}` : ''} | Предмет: ${subject.name} | цель: по ${perNumber} на номер | ФИПИ: ${verifyWithFipi ? 'ВКЛ' : 'ВЫКЛ'}`,
  );
  console.log(
    `Сырых заданий: ${rawList.length} | уже готово: ${readyById.size} | на проверке: ${reviewById.size}\n`,
  );

  let processedNow = 0;
  const usage: TokenUsage = {
    inputTokens: 0,
    outputTokens: 0,
    callsPrimary: 0,
    callsFallback: 0,
  };

  const orderedRawList = orderRoundRobinByKes(rawList);

  for (const raw of orderedRawList) {
    if (processedNow >= maxTotal) {
      console.log(
        `\nДостигнут лимит запуска --limit=${maxTotal}. Останавливаемся.`,
      );
      break;
    }

    if (readyById.has(raw.sourceId) || reviewById.has(raw.sourceId)) {
      continue;
    }

    if (raw.plainText.includes('\uFFFD')) {
      console.warn(
        `  ⚠ Пропуск ${raw.sourceId}: битая кодировка () — удали старый data/raw/${subject.slug}.json и перепарси.`,
      );
      continue;
    }

    if (
      raw.categoryNumber !== null &&
      (countByNumber.get(raw.categoryNumber) ?? 0) >= perNumber
    ) {
      continue;
    }

    const allNumbersFull = subject.categories.every(
      (c) => (countByNumber.get(c.number) ?? 0) >= perNumber,
    );
    if (allNumbersFull) {
      console.log(
        `\n🎉 По всем номерам предмета "${subject.name}" уже набрано по ${perNumber} заданий!`,
      );
      break;
    }

    console.log(`[${processedNow + 1}] Обрабатываем ${raw.sourceId}...`);
    const triedAnswers: string[] = [];

    try {
      const attempt1 = await callOpenAiCompatibleWithRetry(
        client,
        model,
        buildPrompt(subject, raw),
        raw.imageFiles,
        solverState,
        { attachImages, reasoningEffort: primaryReasoning },
      );
      let solved = attempt1.data;
      usage.inputTokens += attempt1.inputTokens;
      usage.outputTokens += attempt1.outputTokens;
      usage.callsPrimary++;
      processedNow++;

      if (!solved.canBeSolvedInQuiz) {
        console.log(
          `  ⏭ Пропущено (не подходит для краткого ответа викторины).`,
        );
        reviewById.set(raw.sourceId, {
          sourceId: raw.sourceId,
          subjectSlug: subject.slug,
          reason:
            'Модель пометила задание как неподходящее для краткого ответа (2-я часть или нет аудио/текста)',
          plainText: raw.plainText,
          imageFiles: raw.imageFiles,
          triedAnswers: [],
          lastCategoryNumber: solved.categoryNumber,
          lastExplanation: solved.explanation,
        });
        writeJsonFile(reviewFile, [...reviewById.values()]);
        await sleep(delayMs);
        continue;
      }

      if (!validNumbers.has(solved.categoryNumber)) {
        console.log(
          `  ⚠ Номер КИМ №${solved.categoryNumber} отсутствует в catalog.ts → в review.`,
        );
        reviewById.set(raw.sourceId, {
          sourceId: raw.sourceId,
          subjectSlug: subject.slug,
          reason: `Неизвестный номер КИМ: ${solved.categoryNumber}`,
          plainText: raw.plainText,
          imageFiles: raw.imageFiles,
          triedAnswers: [solved.answer],
          lastCategoryNumber: solved.categoryNumber,
          lastExplanation: solved.explanation,
        });
        writeJsonFile(reviewFile, [...reviewById.values()]);
        await sleep(delayMs);
        continue;
      }

      if ((countByNumber.get(solved.categoryNumber) ?? 0) >= perNumber) {
        console.log(
          `  • Номер №${solved.categoryNumber} уже заполнен (${perNumber}/${perNumber}), пропускаем.`,
        );
        await sleep(delayMs);
        continue;
      }

      triedAnswers.push(solved.answer);
      let isVerified = Boolean(raw.knownAnswers && raw.knownAnswers.length > 0);
      let accepted = raw.knownAnswers ?? buildAcceptedAnswers(solved.answer);

      if (!isVerified && verifyWithFipi && raw.fipiMeta) {
        await sleep(1000);
        let verdict = await oracle.checkAnswer(raw.fipiMeta, solved.answer);
        console.log(`  → ФИПИ проверка "${solved.answer}": ${verdict}`);

        if (verdict === 'wrong') {
          await sleep(delayMs);
          console.log(`  ↻ Попытка 2 (${fallbackModel})...`);
          const attempt2 = await callOpenAiCompatibleWithRetry(
            client,
            fallbackModel,
            buildPrompt(subject, raw, { wrongAnswer: solved.answer }),
            raw.imageFiles,
            solverState,
            { attachImages, reasoningEffort: fallbackReasoning },
          );
          solved = attempt2.data;
          usage.inputTokens += attempt2.inputTokens;
          usage.outputTokens += attempt2.outputTokens;
          usage.callsFallback++;
          processedNow++;
          triedAnswers.push(solved.answer);

          await sleep(1000);
          verdict = await oracle.checkAnswer(raw.fipiMeta, solved.answer);
          console.log(`  → ФИПИ проверка #2 "${solved.answer}": ${verdict}`);
        }

        if (verdict === 'correct') {
          isVerified = true;
          accepted = buildAcceptedAnswers(solved.answer);
        } else if (verdict === 'wrong') {
          reviewById.set(raw.sourceId, {
            sourceId: raw.sourceId,
            subjectSlug: subject.slug,
            reason: 'Обе попытки модели не прошли проверку на сервере ФИПИ',
            plainText: raw.plainText,
            imageFiles: raw.imageFiles,
            triedAnswers,
            lastCategoryNumber: solved.categoryNumber,
            lastExplanation: solved.explanation,
          });
          writeJsonFile(reviewFile, [...reviewById.values()]);
          await sleep(delayMs);
          continue;
        } else {
          console.warn(
            '  ⚠ Автопроверка ФИПИ вернула unavailable. Сохраняем в review.',
          );
          reviewById.set(raw.sourceId, {
            sourceId: raw.sourceId,
            subjectSlug: subject.slug,
            reason:
              'Автопроверка ФИПИ недоступна — проверьте ответ и поля checkAnswer() в fipi-parse.ts',
            plainText: raw.plainText,
            imageFiles: raw.imageFiles,
            triedAnswers,
            lastCategoryNumber: solved.categoryNumber,
            lastExplanation: solved.explanation,
          });
          writeJsonFile(reviewFile, [...reviewById.values()]);
          await sleep(delayMs);
          continue;
        }
      }

      const ready: ReadyExercise = {
        sourceId: raw.sourceId,
        subjectSlug: subject.slug,
        categoryNumber: solved.categoryNumber,
        type: 'SHORT_ANSWER',
        content: solved.contentMarkdown.trim(),
        imageFile: raw.imageFiles[0] ?? null,
        attachmentFiles: raw.attachmentFiles,
        acceptedAnswers: accepted,
        options: [],
        explanation: solved.explanation.trim(),
        difficulty: solved.difficulty,
        verified: isVerified,
      };

      readyById.set(ready.sourceId, ready);
      countByNumber.set(
        ready.categoryNumber,
        (countByNumber.get(ready.categoryNumber) ?? 0) + 1,
      );
      writeJsonFile(readyFile, [...readyById.values()]);

      console.log(
        `  ✓ Сохранено: №${ready.categoryNumber} | ответ="${ready.acceptedAnswers[0]}" | ${ready.difficulty} (${countByNumber.get(ready.categoryNumber)}/${perNumber})`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'QUOTA_OR_BALANCE_EXCEEDED') {
        console.warn(
          '\n⏸ Закончился баланс или дневная квота API. Весь прогресс сохранён — пополни баланс и перезапусти скрипт!',
        );
        break;
      }
      if (msg.includes('CAPTCHA')) {
        console.warn(`\n⏸ ${msg}`);
        break;
      }
      console.error(`  ✗ Ошибка на ${raw.sourceId}: ${msg}`);
    }

    await sleep(delayMs);
  }

  console.log('\n=== Итог по номерам КИМ ===');
  for (const cat of subject.categories) {
    const cnt = countByNumber.get(cat.number) ?? 0;
    console.log(
      `  №${String(cat.number).padStart(2, ' ')}: ${cnt}/${perNumber} (${cat.name})`,
    );
  }
  console.log(
    `\nГотово: ${readyById.size} → data/exercises/${subject.slug}.json | На проверку: ${reviewById.size} → data/review/${subject.slug}.json`,
  );
  console.log(
    `Расход за запуск: ${model} ×${usage.callsPrimary}, ${fallbackModel} ×${usage.callsFallback} | ` +
      `вход: ${usage.inputTokens.toLocaleString('ru-RU')} ток., выход: ${usage.outputTokens.toLocaleString('ru-RU')} ток.`,
  );
}

main().catch((err) => {
  console.error('Критическая ошибка AI solver:', err);
  process.exit(1);
});
