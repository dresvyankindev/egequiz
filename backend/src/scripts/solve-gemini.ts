/*
 * Запуск (из backend/):
 *   npm run solve:ai -- --subject=math-prof --per-number=5 --concurrency=3
 *   npm run solve:ai -- --core --per-number=5 --concurrency=3
 *   npm run solve:ai -- --subject=russian --per-number=5 --retry-review
 *   npm run solve:ai -- --subject=informatics --numbers=26,27 --per-number=5 --no-verify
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
import {
  CORE_SUBJECT_SLUGS,
  findSubjectInCatalog,
  type SubjectSeed,
} from './catalog.js';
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
  sanitizeMarkdownContent,
  sleep,
  validateMarkdownQuality,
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
        'Чистый текст условия задания в Markdown + LaTeX ($...$ для формул в строке, $$...$$ для формул на отдельной строке). Включай все нумерованные варианты/таблицы, если они есть. БЕЗ HTML-тегов, БЕЗ ссылок на картинки ![...](...) и БЕЗ самого ответа.',
    },
    answer: {
      type: 'string',
      description:
        'Точный краткий ответ строго в формате бланка ЕГЭ: десятичная дробь через запятую (0,25), без единиц измерения; для выбора нескольких вариантов — цифры слитно в порядке возрастания (134); для соответствий — цифры в порядке букв (2134); слова слитно без пробелов.',
    },
    explanation: {
      type: 'string',
      description:
        'Чёткое пошаговое объяснение решения школьными методами (2–5 шагов) на русском языке в Markdown + LaTeX.',
    },
    difficulty: {
      type: 'string',
      enum: ['EASY', 'AVERAGE', 'HARD', 'EXTREME'],
      description: 'Оценка сложности задания для ученика 11 класса.',
    },
    canBeSolvedInQuiz: {
      type: 'boolean',
      description:
        'true, если задание 1-й части имеет однозначный краткий ответ и всё условие (с учётом приложенных картинок и файлов) присутствует.',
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
  'Ты — опытный эксперт-методист ЕГЭ и школьный учитель высшей категории.',
  'Отвечай СТРОГО валидным JSON-объектом без пояснений до или после JSON и без markdown-обёртки.',
  'Никогда не вставляй в contentMarkdown ссылки на изображения вида ![...](...) или теги <img> — иллюстрации отображаются интерфейсом отдельно.',
  'Поля JSON: categoryNumber (integer), contentMarkdown (string), answer (string), explanation (string), difficulty ("EASY" | "AVERAGE" | "HARD" | "EXTREME"), canBeSolvedInQuiz (boolean).',
].join(' ');

const SUBJECT_METHODOLOGY_HINTS: Record<string, string> = {
  'math-prof':
    'Методика разбора (Математика): используй строго школьные теоремы и формулы (планиметрия, стереометрия, производная, классическое определение вероятности, свойства логарифмов/степеней). Пиши формулы в LaTeX, показывай подстановку чисел и вычисление.',
  physics:
    'Методика разбора (Физика): начинай с записи ключевого школьного закона/формулы (в СИ), затем подставляй числовые значения и показывай расчёт. Для заданий на анализ процессов/изменение величин кратко разбери каждый пункт (1–5 или А, Б).',
  russian:
    'Методика разбора (Русский язык): опирайся на школьные правила орфографии, пунктуации и грамматики. Для заданий с выбором номеров (например, 1–5) коротко поясни, почему выбранные пункты подходят, а остальные — нет.',
  informatics:
    'Методика разбора (Информатика): опиши понятный школьнику способ решения — ручной логический/математический разбор или чёткий алгоритм решения (например, идею программы на Python / обработки таблицы), приводящий к точному ответу.',
};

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
  retryHint?: { wrongAnswer: string; extraNote?: string },
): string {
  const categoriesList = subject.categories
    .map((c) => `- №${c.number}: ${c.name}`)
    .join('\n');

  const lines: string[] = [
    `Предмет ЕГЭ: «${subject.name}».`,
    'Тебе дано сырое задание из официального банка ЕГЭ (к сообщению могут быть прикреплены изображения схем/графиков/таблиц).',
    '',
    'Твоя задача:',
    '1. Определить точный номер задания КИМ (`categoryNumber`) СТРОГО из списка ниже.',
    '2. Перевести условие в чистый, аккуратный Markdown + LaTeX:',
    '   - все формулы, дроби, степени, корни, векторы и индексы оформляй через `$...$` или `$$...$$` (не оставляй HTML/MathML-теги);',
    '   - таблицы оформляй как Markdown-таблицы;',
    '   - если есть нумерованные утверждения/варианты `1)`, `2)`, `3)`… или текст с пронумерованными предложениями `(1)...(2)...` — обязательно сохрани их полностью;',
    '   - ЗАПРЕЩЕНО добавлять markdown-картинки `![...](...)` или выдумывать URL изображений — все картинки уже выводятся под карточкой вопроса автоматически.',
    '3. Поставь `canBeSolvedInQuiz: false` ТОЛЬКО если задание относится ко 2-й части с развёрнутым ответом ИЛИ в условии физически отсутствует текст/картинка, без которых решить невозможно.',
    '4. Найти точный краткий ответ СТРОГО в формате бланка ЕГЭ:',
    '   - десятичные дроби через запятую (`0,5`, `-12,25`), без единиц измерения (`м/с`, `°`, `%`, `руб`);',
    '   - для выбора нескольких верных вариантов (checkbox) — цифры слитно БЕЗ пробелов и запятых В ПОРЯДКЕ ВОЗРАСТАНИЯ (например `134`);',
    '   - для установления соответствия / последовательности — цифры слитно в строгом порядке букв (например `2134`);',
    '   - для одиночного выбора (radio) — одна цифра верного варианта (`1`–`4`);',
    '   - для парных числовых ответов (Информатика №26–27) — числа через один пробел;',
    '   - слова/словосочетания — слитно без пробелов, строчными буквами.',
    '5. Написать понятный школьный разбор решения (2–5 шагов) в `explanation`.',
    SUBJECT_METHODOLOGY_HINTS[subject.slug] ??
      'Методика разбора: используй ясный школьный метод решения по шагам, понятный выпускнику 11 класса.',
    '',
    'Список допустимых номеров КИМ для этого предмета:',
    categoriesList,
  ];

  if (raw.categoryNumber !== null) {
    lines.push(
      '',
      `Номер КИМ уже известен из источника: №${raw.categoryNumber}. Используй строго его.`,
    );
  }

  if (raw.kesTopics.length > 0) {
    lines.push('', `Разделы КЭС из карточки ФИПИ: ${raw.kesTopics.join(' | ')}`);
  }

  if (raw.imageFiles.length > 0) {
    lines.push(
      '',
      `К этому заданию прикреплено изображений: ${raw.imageFiles.length} (они переданы вместе с этим запросом и будут показаны ученику). Не дублируй их ссылками в Markdown.`,
    );
  }

  if (raw.attachmentFiles.length > 0) {
    lines.push(
      '',
      `К заданию приложены файлы-вложения (${raw.attachmentFiles.length} шт.) — в викторине ученик сможет скачать их прямо из карточки вопроса.`,
      'НЕ ставь canBeSolvedInQuiz: false из-за упоминания файла в условии!',
    );
  }

  if (raw.fipiMeta) {
    const kindDesc: Record<string, string> = {
      checkbox:
        'Выбор нескольких верных вариантов (checkbox) — ответ запиши цифрами слитно В ПОРЯДКЕ ВОЗРАСТАНИЯ (например 134).',
      radio:
        'Выбор одного верного варианта (radio) — ответ запиши одной цифрой номера варианта (например 2).',
      select: `Установление соответствия (${raw.fipiMeta.selectLabels?.join(', ') || 'А, Б, ...'}) — ответ запиши цифрами слитно в строгом порядке букв (например 2134).`,
      text: 'Краткий ввод ответа (число, слово или последовательность цифр по условию).',
    };
    lines.push('', `Тип поля ответа на ФИПИ: ${kindDesc[raw.fipiMeta.inputKind]}`);

    if (raw.fipiMeta.rawOptions && raw.fipiMeta.rawOptions.length > 0) {
      lines.push(
        'Нумерованные варианты ответа из карточки ФИПИ (обязательно включи их в contentMarkdown):',
        ...raw.fipiMeta.rawOptions,
      );
    }
  }

  if (raw.knownAnswers && raw.knownAnswers.length > 0) {
    lines.push(
      '',
      `ПРАВИЛЬНЫЙ ОТВЕТ УЖЕ ИЗВЕСТЕН ИЗ ИСТОЧНИКА: "${raw.knownAnswers[0]}".`,
      'НЕ меняй ответ — верни именно его в поле `answer`, поставь `canBeSolvedInQuiz: true` (если условие и иллюстрации на месте) и напиши под него чёткое школьное объяснение.',
    );
  }

  if (retryHint) {
    lines.push(
      '',
      `ВАЖНО! Прошлая попытка дала ответ "${retryHint.wrongAnswer}", и официальная проверка ФИПИ отклонила его как НЕВЕРНЫЙ.`,
      `Ответ "${retryHint.wrongAnswer}" ГАРАНТИРОВАННО НЕПРАВИЛЬНЫЙ — НЕ повторяй его!`,
      'Перерешай задачу с нуля: проверь все вычисления, знаки, каждый вариант утверждения, что именно спрашивают в вопросе и формат записи для бланка ЕГЭ.',
    );
    if (retryHint.extraNote) {
      lines.push(retryHint.extraNote);
    }
  }

  const sanitizedRawHtml = raw.rawHtml
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/data:image\/[^"'\s>]+/gi, '');

  lines.push(
    '',
    '--- СЫРОЙ ТЕКСТ ЗАДАНИЯ ---',
    raw.plainText,
    '',
    '--- СЫРОЙ HTML (для точных степеней, индексов, MathML и таблиц) ---',
    sanitizedRawHtml.slice(0, 8000),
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
    temperature: number;
    reasoningEffort?: ReasoningEffort;
  },
): Promise<{ data: SolveResult; inputTokens: number; outputTokens: number }> {
  const userContent: ChatCompletionContentPart[] = [
    { type: 'text', text: prompt },
  ];

  if (options.attachImages) {
    for (const rel of imageRelPaths.slice(0, 6)) {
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
        temperature: options.temperature,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: userContent.length === 1 ? prompt : userContent,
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
        const waitSec = attempt * 8;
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
    const key =
      item.categoryNumber !== null
        ? `cat:${item.categoryNumber}`
        : (item.kesTopics[0] ?? '__unknown__');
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

// Последовательная очередь для обращений к ФИПИ solve.php (чтобы параллельный AI не триггерил капчу)
class SerialRateLimiter {
  private chain: Promise<void> = Promise.resolve();
  private lastRunAt = 0;

  constructor(private readonly minIntervalMs: number) {}

  run<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.chain.then(async () => {
      const wait = this.lastRunAt + this.minIntervalMs - Date.now();
      if (wait > 0) await sleep(wait);
      this.lastRunAt = Date.now();
      return fn();
    });
    this.chain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }
}

async function solveSubject(
  subject: SubjectSeed,
  client: OpenAI,
  solverState: SolverState,
  opts: {
    model: string;
    fallbackModel: string;
    primaryReasoning?: ReasoningEffort;
    fallbackReasoning?: ReasoningEffort;
    perNumber: number;
    maxTotal: number;
    delayMs: number;
    concurrency: number;
    verifyWithFipi: boolean;
    attachImages: boolean;
    retryReview: boolean;
    targetNumbers?: Set<number>;
  },
): Promise<{ stopAll: boolean }> {
  const rawFile = resolve(RAW_DIR, `${subject.slug}.json`);
  const readyFile = resolve(EXERCISES_DIR, `${subject.slug}.json`);
  const reviewFile = resolve(REVIEW_DIR, `${subject.slug}.json`);

  const rawList = readJsonFile<RawExercise[]>(rawFile, []);
  if (rawList.length === 0) {
    console.warn(
      `⏭ Файл ${rawFile} пуст или не существует. Сначала запусти parse:fipi / parse:kege.`,
    );
    return { stopAll: false };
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

  const oracle = new FipiOracle();
  const fipiLimiter = new SerialRateLimiter(850);

  console.log(
    `\n=== AI Solver | ${subject.name} (${subject.slug}) | модель: ${opts.model}${opts.fallbackModel !== opts.model ? ` → ${opts.fallbackModel}` : ''} | потоков: ${opts.concurrency} | ФИПИ: ${opts.verifyWithFipi ? 'ВКЛ' : 'ВЫКЛ'} ===`,
  );
  console.log(
    `Сырых: ${rawList.length} | готово: ${readyById.size} | в review: ${reviewById.size}${opts.retryReview ? ' (повторная проверка review ВКЛ)' : ''}\n`,
  );

  const candidates = orderRoundRobinByKes(rawList).filter((raw) => {
    if (readyById.has(raw.sourceId)) return false;
    if (!opts.retryReview && reviewById.has(raw.sourceId)) return false;
    if (raw.plainText.includes('\uFFFD')) {
      console.warn(
        `  ⚠ Пропуск ${raw.sourceId}: битая кодировка (\\uFFFD) — перепарси raw/${subject.slug}.json.`,
      );
      return false;
    }
    if (
      opts.targetNumbers &&
      raw.categoryNumber !== null &&
      !opts.targetNumbers.has(raw.categoryNumber)
    ) {
      return false;
    }
    if (
      raw.categoryNumber !== null &&
      (countByNumber.get(raw.categoryNumber) ?? 0) >= opts.perNumber
    ) {
      return false;
    }
    return true;
  });

  let cursor = 0;
  let processedNow = 0;
  let stopReason: 'quota' | 'captcha' | 'full' | 'limit' | null = null;

  const usage: TokenUsage = {
    inputTokens: 0,
    outputTokens: 0,
    callsPrimary: 0,
    callsFallback: 0,
  };

  const persist = () => {
    writeJsonFile(readyFile, [...readyById.values()]);
    writeJsonFile(reviewFile, [...reviewById.values()]);
  };

  const checkAllFull = (): boolean => {
    const numbersToCheck = opts.targetNumbers
      ? subject.categories.filter((c) => opts.targetNumbers!.has(c.number))
      : subject.categories;
    return numbersToCheck.every(
      (c) => (countByNumber.get(c.number) ?? 0) >= opts.perNumber,
    );
  };

  const worker = async () => {
    while (!stopReason) {
      if (processedNow >= opts.maxTotal) {
        stopReason = 'limit';
        return;
      }
      if (checkAllFull()) {
        stopReason = 'full';
        return;
      }

      const raw = candidates[cursor++];
      if (!raw) return;

      if (
        raw.categoryNumber !== null &&
        (countByNumber.get(raw.categoryNumber) ?? 0) >= opts.perNumber
      ) {
        continue;
      }

      const taskIndex = ++processedNow;
      console.log(`[${taskIndex}] Обрабатываем ${raw.sourceId}...`);
      const triedAnswers: string[] = [];

      try {
        const attempt1 = await callOpenAiCompatibleWithRetry(
          client,
          opts.model,
          buildPrompt(subject, raw),
          raw.imageFiles,
          solverState,
          {
            attachImages: opts.attachImages,
            temperature: 0.1,
            reasoningEffort: opts.primaryReasoning,
          },
        );
        let solved = attempt1.data;
        usage.inputTokens += attempt1.inputTokens;
        usage.outputTokens += attempt1.outputTokens;
        usage.callsPrimary++;

        const hasKnownAnswer = Boolean(
          raw.knownAnswers && raw.knownAnswers.length > 0,
        );

        // Для КЕГЭ с известным ответом и наличием текста/картинок не даём отбрасывать из-за файлов
        if (
          !solved.canBeSolvedInQuiz &&
          !(raw.source === 'kege' && hasKnownAnswer)
        ) {
          console.log(
            `  ⏭ [${raw.sourceId}] Пропущено (не подходит для краткого ответа).`,
          );
          reviewById.set(raw.sourceId, {
            sourceId: raw.sourceId,
            subjectSlug: subject.slug,
            reason:
              'Модель пометила задание как неподходящее для краткого ответа (2-я часть или отсутствует фрагмент)',
            plainText: raw.plainText,
            imageFiles: raw.imageFiles,
            triedAnswers: [],
            lastCategoryNumber: solved.categoryNumber,
            lastExplanation: solved.explanation,
          });
          persist();
          if (opts.delayMs > 0) await sleep(opts.delayMs);
          continue;
        }

        const effectiveCategory =
          raw.categoryNumber !== null
            ? raw.categoryNumber
            : solved.categoryNumber;

        if (!validNumbers.has(effectiveCategory)) {
          console.log(
            `  ⚠ [${raw.sourceId}] Номер КИМ №${effectiveCategory} отсутствует в catalog.ts → в review.`,
          );
          reviewById.set(raw.sourceId, {
            sourceId: raw.sourceId,
            subjectSlug: subject.slug,
            reason: `Неизвестный номер КИМ: ${effectiveCategory}`,
            plainText: raw.plainText,
            imageFiles: raw.imageFiles,
            triedAnswers: [solved.answer],
            lastCategoryNumber: effectiveCategory,
            lastExplanation: solved.explanation,
          });
          persist();
          if (opts.delayMs > 0) await sleep(opts.delayMs);
          continue;
        }

        if (
          opts.targetNumbers &&
          !opts.targetNumbers.has(effectiveCategory)
        ) {
          continue;
        }

        if ((countByNumber.get(effectiveCategory) ?? 0) >= opts.perNumber) {
          console.log(
            `  • [${raw.sourceId}] №${effectiveCategory} уже заполнен (${opts.perNumber}/${opts.perNumber}), пропускаем.`,
          );
          continue;
        }

        const isCheckbox = raw.fipiMeta?.inputKind === 'checkbox';
        triedAnswers.push(solved.answer);
        let isVerified = hasKnownAnswer;
        let accepted = hasKnownAnswer
          ? raw.knownAnswers!
          : buildAcceptedAnswers(solved.answer, {
              unorderedDigits: isCheckbox,
            });

        if (!isVerified && opts.verifyWithFipi && raw.fipiMeta) {
          let verdict = await fipiLimiter.run(() =>
            oracle.checkAnswer(raw.fipiMeta!, solved.answer),
          );
          console.log(
            `  → [${raw.sourceId}] ФИПИ проверка "${solved.answer}": ${verdict}`,
          );

          if (verdict === 'wrong') {
            console.log(
              `  ↻ [${raw.sourceId}] Попытка 2 (${opts.fallbackModel})...`,
            );
            const attempt2 = await callOpenAiCompatibleWithRetry(
              client,
              opts.fallbackModel,
              buildPrompt(subject, raw, { wrongAnswer: solved.answer }),
              raw.imageFiles,
              solverState,
              {
                attachImages: opts.attachImages,
                temperature: 0.35,
                reasoningEffort: opts.fallbackReasoning,
              },
            );
            const prevAnswer = solved.answer.trim();
            solved = attempt2.data;
            usage.inputTokens += attempt2.inputTokens;
            usage.outputTokens += attempt2.outputTokens;
            usage.callsFallback++;
            triedAnswers.push(solved.answer);

            if (solved.answer.trim() === prevAnswer) {
              console.log(
                `  → [${raw.sourceId}] Попытка 2 повторила "${solved.answer}", пропускаем повторный запрос ФИПИ.`,
              );
              verdict = 'wrong';
            } else {
              verdict = await fipiLimiter.run(() =>
                oracle.checkAnswer(raw.fipiMeta!, solved.answer),
              );
              console.log(
                `  → [${raw.sourceId}] ФИПИ проверка #2 "${solved.answer}": ${verdict}`,
              );
            }
          }

          if (verdict === 'correct') {
            isVerified = true;
            accepted = buildAcceptedAnswers(solved.answer, {
              unorderedDigits: isCheckbox,
            });
          } else if (verdict === 'wrong') {
            reviewById.set(raw.sourceId, {
              sourceId: raw.sourceId,
              subjectSlug: subject.slug,
              reason: 'Обе попытки модели не прошли проверку на сервере ФИПИ',
              plainText: raw.plainText,
              imageFiles: raw.imageFiles,
              triedAnswers,
              lastCategoryNumber: effectiveCategory,
              lastExplanation: solved.explanation,
            });
            persist();
            if (opts.delayMs > 0) await sleep(opts.delayMs);
            continue;
          } else {
            reviewById.set(raw.sourceId, {
              sourceId: raw.sourceId,
              subjectSlug: subject.slug,
              reason:
                'Автопроверка ФИПИ недоступна — проверьте ответ вручную или повторите позже',
              plainText: raw.plainText,
              imageFiles: raw.imageFiles,
              triedAnswers,
              lastCategoryNumber: effectiveCategory,
              lastExplanation: solved.explanation,
            });
            persist();
            if (opts.delayMs > 0) await sleep(opts.delayMs);
            continue;
          }
        }

        const cleanContent = sanitizeMarkdownContent(solved.contentMarkdown);
        const cleanExplanation = sanitizeMarkdownContent(solved.explanation);
        const mdIssues = validateMarkdownQuality(cleanContent);
        if (mdIssues.length > 0) {
          console.warn(
            `  ⚠ [${raw.sourceId}] Предупреждения по Markdown: ${mdIssues.join('; ')}`,
          );
        }

        if (accepted.length === 0) {
          reviewById.set(raw.sourceId, {
            sourceId: raw.sourceId,
            subjectSlug: subject.slug,
            reason: 'Пустой ответ после нормализации',
            plainText: raw.plainText,
            imageFiles: raw.imageFiles,
            triedAnswers,
            lastCategoryNumber: effectiveCategory,
            lastExplanation: cleanExplanation,
          });
          persist();
          continue;
        }

        const ready: ReadyExercise = {
          sourceId: raw.sourceId,
          subjectSlug: subject.slug,
          categoryNumber: effectiveCategory,
          type: 'SHORT_ANSWER',
          content: cleanContent,
          imageFile: raw.imageFiles[0] ?? null,
          imageFiles: [...raw.imageFiles],
          attachmentFiles: raw.attachmentFiles,
          acceptedAnswers: accepted,
          options: [],
          explanation: cleanExplanation || null,
          difficulty: raw.difficulty ?? solved.difficulty,
          verified: isVerified,
        };

        readyById.set(ready.sourceId, ready);
        reviewById.delete(ready.sourceId);
        countByNumber.set(
          ready.categoryNumber,
          (countByNumber.get(ready.categoryNumber) ?? 0) + 1,
        );
        persist();

        console.log(
          `  ✓ [${raw.sourceId}] №${ready.categoryNumber} | ответ="${ready.acceptedAnswers[0]}"${ready.acceptedAnswers.length > 2 ? ` (+${ready.acceptedAnswers.length - 1} перест.)` : ''} | ${ready.difficulty} (${countByNumber.get(ready.categoryNumber)}/${opts.perNumber})`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === 'QUOTA_OR_BALANCE_EXCEEDED') {
          console.warn(
            '\n⏸ Закончился баланс или дневная квота API. Весь прогресс сохранён!',
          );
          stopReason = 'quota';
          return;
        }
        if (msg.includes('CAPTCHA')) {
          console.warn(`\n⏸ ${msg}`);
          stopReason = 'captcha';
          return;
        }
        console.error(`  ✗ Ошибка на ${raw.sourceId}: ${msg}`);
      }

      if (opts.delayMs > 0) await sleep(opts.delayMs);
    }
  };

  const workerCount = Math.max(1, Math.min(opts.concurrency, candidates.length || 1));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  if (stopReason === 'full') {
    console.log(
      `\n🎉 По всем номерам предмета "${subject.name}" набрано по ${opts.perNumber} заданий!`,
    );
  } else if (stopReason === 'limit') {
    console.log(`\nДостигнут лимит запуска --limit=${opts.maxTotal}.`);
  }

  console.log('\n=== Итог по номерам КИМ ===');
  for (const cat of subject.categories) {
    const cnt = countByNumber.get(cat.number) ?? 0;
    const mark = cnt >= opts.perNumber ? '✓' : '·';
    console.log(
      `  ${mark} №${String(cat.number).padStart(2, ' ')}: ${cnt}/${opts.perNumber} (${cat.name})`,
    );
  }
  console.log(
    `\nГотово: ${readyById.size} → data/exercises/${subject.slug}.json | В review: ${reviewById.size} → data/review/${subject.slug}.json`,
  );
  console.log(
    `Расход: ${opts.model} ×${usage.callsPrimary}, ${opts.fallbackModel} ×${usage.callsFallback} | ` +
      `вход: ${usage.inputTokens.toLocaleString('ru-RU')} ток., выход: ${usage.outputTokens.toLocaleString('ru-RU')} ток.`,
  );

  return { stopAll: stopReason === 'quota' || stopReason === 'captcha' };
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const subjectSlug = typeof args.subject === 'string' ? args.subject : null;
  const runCore = args.core === true;
  const perNumber = Number(args['per-number'] ?? 5);
  const maxTotal = Number(args.limit ?? 150);
  const delayMs = Number(args.delay ?? 400);
  const concurrency = Math.max(1, Math.min(10, Number(args.concurrency ?? 3)));
  const verifyWithFipi = args['no-verify'] !== true;
  const attachImages = args['no-images'] !== true;
  const retryReview = args['retry-review'] === true;

  const targetNumbers =
    typeof args.numbers === 'string'
      ? new Set(
          args.numbers
            .split(',')
            .map((n) => Number(n.trim()))
            .filter((n) => Number.isInteger(n) && n > 0),
        )
      : undefined;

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

  if (!subjectSlug && !runCore) {
    console.log('Укажи предмет через --subject=<slug> или --core! Примеры:');
    console.log('  npm run solve:ai -- --core --per-number=5 --concurrency=3');
    console.log('  npm run solve:ai -- --subject=russian --per-number=5 --retry-review');
    process.exit(1);
  }

  if (!apiKey) {
    console.error(
      'Не найден API-ключ в backend/.env!\n' +
        'Добавь в backend/.env:\n' +
        '  AI_API_KEY=sk-...\n' +
        '  AI_BASE_URL=https://твой-провайдер/v1\n' +
        '  AI_MODEL=...',
    );
    process.exit(1);
  }

  const targetSlugs = runCore ? [...CORE_SUBJECT_SLUGS] : [subjectSlug!];
  const subjects = targetSlugs
    .map((s) => findSubjectInCatalog(s))
    .filter((s): s is SubjectSeed => Boolean(s));

  if (subjects.length === 0) {
    console.error(`Предмет "${subjectSlug}" не найден в catalog.ts.`);
    process.exit(1);
  }

  const client = new OpenAI({
    apiKey,
    ...(baseURL ? { baseURL } : {}),
    timeout: 90_000,
    maxRetries: 0,
  });

  const solverState: SolverState = {
    formatMode: initialFormatMode,
    allowReasoningEffort: primaryReasoning !== undefined,
  };

  console.log(
    `=== AI Solver (OpenAI-compatible) | URL: ${baseURL ?? 'https://api.openai.com/v1'} ===`,
  );

  for (const subject of subjects) {
    const { stopAll } = await solveSubject(subject, client, solverState, {
      model,
      fallbackModel,
      primaryReasoning,
      fallbackReasoning,
      perNumber,
      maxTotal,
      delayMs,
      concurrency,
      verifyWithFipi,
      attachImages,
      retryReview,
      targetNumbers,
    });
    if (stopAll) break;
  }
}

main().catch((err) => {
  console.error('Критическая ошибка AI solver:', err);
  process.exit(1);
});
