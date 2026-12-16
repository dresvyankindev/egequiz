/*
 * Запуск (из backend/):
 *   npm run parse:fipi -- --subject=math-prof --limit=40
 *   npm run parse:fipi -- --all --limit=30
 *   npm run parse:fipi -- --subject=physics --proj=<PROJ_ID> --pages=5
 */

import * as cheerio from 'cheerio';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { Agent as HttpsAgent, request as httpsRequest } from 'node:https';
import { extname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { EGE_CATALOG, findSubjectInCatalog, type SubjectSeed } from './catalog.js';
import {
  DATA_DIR,
  RAW_DIR,
  type FipiQuestionMeta,
  type RawExercise,
  parseCliArgs,
  readJsonFile,
  sleep,
  writeJsonFile,
} from './types.js';

const FIPI_ORIGIN = 'https://ege.fipi.ru/';
const FIPI_BASE = 'https://ege.fipi.ru/bank/';
const ALLOWED_FIPI_HOSTS = new Set(['ege.fipi.ru', 'fipi.ru']);
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function decodeFipiBody(body: Buffer, contentType: string): string {
  const lower = contentType.toLowerCase();
  if (lower.includes('utf-8') || lower.includes('utf8')) {
    return body.toString('utf-8');
  }
  return new TextDecoder('windows-1251').decode(body);
}

const fipiHttpsAgent = new HttpsAgent({
  rejectUnauthorized: false,
  keepAlive: true,
});

interface FipiHttpResponse {
  status: number;
  ok: boolean;
  body: Buffer;
  contentType: string;
  setCookies: string[];
}

async function fipiRequest(
  rawUrl: string,
  options: {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: string;
  } = {},
  redirectDepth = 0,
): Promise<FipiHttpResponse> {
  if (redirectDepth > 5) {
    throw new Error(`Слишком много редиректов на ${rawUrl}`);
  }

  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' || !ALLOWED_FIPI_HOSTS.has(parsed.hostname)) {
    throw new Error(
      `fipiRequest разрешён только для ege.fipi.ru, получено: ${parsed.origin}`,
    );
  }

  const method = options.method ?? 'GET';
  const payload = options.body ? Buffer.from(options.body, 'utf-8') : null;
  const headers: Record<string, string> = {
    'User-Agent': USER_AGENT,
    ...options.headers,
    ...(payload ? { 'Content-Length': String(payload.byteLength) } : {}),
  };

  const res = await new Promise<{
    status: number;
    location: string | undefined;
    contentType: string;
    setCookies: string[];
    body: Buffer;
  }>((resolvePromise, rejectPromise) => {
    const req = httpsRequest(
      parsed,
      {
        method,
        headers,
        agent: fipiHttpsAgent,
        timeout: 30_000,
      },
      (incoming) => {
        const chunks: Buffer[] = [];
        incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
        incoming.on('end', () => {
          const rawCookies = incoming.headers['set-cookie'];
          resolvePromise({
            status: incoming.statusCode ?? 0,
            location:
              typeof incoming.headers.location === 'string'
                ? incoming.headers.location
                : undefined,
            contentType: String(incoming.headers['content-type'] ?? ''),
            setCookies: Array.isArray(rawCookies)
              ? rawCookies
              : rawCookies
                ? [rawCookies]
                : [],
            body: Buffer.concat(chunks),
          });
        });
        incoming.on('error', rejectPromise);
      },
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Таймаут запроса к ${rawUrl}`));
    });
    req.on('error', rejectPromise);
    if (payload) req.write(payload);
    req.end();
  });

  if ([301, 302, 303, 307, 308].includes(res.status) && res.location) {
    const nextUrl = new URL(res.location, parsed).toString();
    const nextRes = await fipiRequest(
      nextUrl,
      {
        method: res.status === 303 ? 'GET' : method,
        headers: options.headers,
        body: res.status === 303 ? undefined : options.body,
      },
      redirectDepth + 1,
    );
    return {
      ...nextRes,
      setCookies: [...res.setCookies, ...nextRes.setCookies],
    };
  }

  return {
    status: res.status,
    ok: res.status >= 200 && res.status < 300,
    body: res.body,
    contentType: res.contentType,
    setCookies: res.setCookies,
  };
}

function extractCookieHeader(setCookies: string[]): string {
  return setCookies
    .map((c) => c.split(';')[0]?.trim())
    .filter(Boolean)
    .join('; ');
}

export class FipiOracle {
  private cookie = '';

  async initSession(projId: string): Promise<void> {
    const url = `${FIPI_BASE}index.php?proj=${encodeURIComponent(projId)}`;
    const res = await fipiRequest(url, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) {
      throw new Error(`ФИПИ вернул HTTP ${res.status} на ${url}`);
    }
    this.cookie = extractCookieHeader(res.setCookies);
  }

  async fetchQuestionsPage(projId: string, page: number): Promise<string> {
    const url = `${FIPI_BASE}questions.php?proj=${encodeURIComponent(projId)}&page=${page}`;
    const res = await fipiRequest(url, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        Referer: `${FIPI_BASE}index.php?proj=${encodeURIComponent(projId)}`,
        ...(this.cookie ? { Cookie: this.cookie } : {}),
      },
    });

    if (!res.ok) {
      throw new Error(`ФИПИ вернул HTTP ${res.status} на странице ${page}`);
    }

    const updatedCookie = extractCookieHeader(res.setCookies);
    if (updatedCookie) this.cookie = updatedCookie;

    return decodeFipiBody(res.body, res.contentType);
  }

  async downloadAsset(assetUrl: string): Promise<{ buffer: Buffer; contentType: string }> {
    const res = await fipiRequest(assetUrl, {
      headers: {
        Referer: FIPI_BASE,
        ...(this.cookie ? { Cookie: this.cookie } : {}),
      },
    });
    if (!res.ok) {
      throw new Error(`Не удалось скачать файл ${assetUrl} (HTTP ${res.status})`);
    }
    return {
      buffer: res.body,
      contentType: res.contentType,
    };
  }

  async checkAnswer(
    meta: FipiQuestionMeta,
    answer: string,
  ): Promise<'correct' | 'wrong' | 'unavailable'> {
    if (!meta.guid) {
      return 'unavailable';
    }
    if (!this.cookie) {
      await this.initSession(meta.projId);
    }

    const checkUrl = `${FIPI_BASE}solve.php`;
    const body = new URLSearchParams({
      guid: meta.guid,
      answer: answer.trim(),
      ajax: '1',
      proj: meta.projId,
    });

    const res = await fipiRequest(checkUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
        Referer: `${FIPI_BASE}questions.php?proj=${encodeURIComponent(meta.projId)}`,
        ...(this.cookie ? { Cookie: this.cookie } : {}),
      },
      body: body.toString(),
    });

    if (!res.ok) {
      return 'unavailable';
    }

    const text = decodeFipiBody(res.body, res.contentType).trim();
    const lower = text.toLowerCase();

    if (lower.includes('captcha') || lower.includes('капча')) {
      throw new Error(
        'ФИПИ запросил проверку (CAPTCHA). Останавливаем скрипт — прогресс сохранён.',
      );
    }

    if (text === '1' || text === '3') return 'correct';
    if (text === '0' || text === '2') return 'wrong';

    return 'unavailable';
  }
}

function guessImageExt(url: string, contentType: string): string {
  const cleanPath = url.split('?')[0] ?? '';
  const fromUrl = extname(cleanPath).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'].includes(fromUrl)) {
    return fromUrl;
  }
  if (contentType.includes('png')) return '.png';
  if (contentType.includes('webp')) return '.webp';
  if (contentType.includes('svg')) return '.svg';
  return '.jpg';
}

async function parseFipiPageHtml(
  html: string,
  subject: SubjectSeed,
  projId: string,
  oracle: FipiOracle,
): Promise<RawExercise[]> {
  const $ = cheerio.load(html);
  const results: RawExercise[] = [];

  const blocks = $('.qblock');
  if (blocks.length === 0) {
    return results;
  }

  const imagesDir = resolve(RAW_DIR, subject.slug, 'images');
  mkdirSync(imagesDir, { recursive: true });

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks.eq(i);

    const textInput = block.find('input[type="text"], input:not([type])');
    const radioInputs = block.find('input[type="radio"]');
    const checkboxInputs = block.find('input[type="checkbox"]');

    let inputKind: FipiQuestionMeta['inputKind'] | null = null;
    if (radioInputs.length > 0) inputKind = 'radio';
    else if (checkboxInputs.length > 0) inputKind = 'checkbox';
    else if (textInput.length > 0) inputKind = 'text';

    if (!inputKind) continue;

    const infoBlock = block.next();

    const infoText = infoBlock.text().toLowerCase();
    if (infoText.includes('развернут')) continue;

    const rawImageSources = new Set<string>();
    block.find('script').each((_, el) => {
      const scriptBody = $(el).html() ?? '';
      for (const match of scriptBody.matchAll(
        /ShowPictureQ(?:BL)?\s*\(\s*['"]([^'"]+)['"]/gi,
      )) {
        const cleaned = match[1].replaceAll('. ', '.').trim();
        if (cleaned) rawImageSources.add(new URL(cleaned, FIPI_ORIGIN).toString());
      }
    });
    block.find('img').each((_, el) => {
      const src = $(el).attr('src');
      if (src && !src.startsWith('data:')) {
        rawImageSources.add(new URL(src, FIPI_BASE).toString());
      }
    });

    const questionCell = block.find('td.cell_0').first();
    const contentSource = questionCell.length > 0 ? questionCell.clone() : block.clone();
    contentSource.find('script, style, button, input, .hint, .submit-outblock').remove();
    const rawHtml = (contentSource.html() ?? '').trim();
    const plainText = contentSource.text().replace(/\s+/g, ' ').trim();

    const canselectId = infoBlock.find('.canselect').first().text().trim();
    const rawIdAttr =
      canselectId ||
      (block.attr('id') ?? '').replace(/^q/i, '') ||
      block.find('[data-qid]').attr('data-qid') ||
      '';
    const qidMatch = rawIdAttr.match(/[A-Za-z0-9]{5,12}/);
    const contentHash = createHash('sha256')
      .update(plainText || rawHtml)
      .digest('hex')
      .slice(0, 10);
    const qid = qidMatch ? qidMatch[0] : `h_${contentHash}`;

    const guid =
      block.find('input[name="guid"]').first().attr('value') ??
      block.attr('data-guid') ??
      undefined;

    const kesTopics: string[] = [];
    infoBlock.find('td.param-row div').each((_, el) => {
      const txt = $(el).text().replace(/\s+/g, ' ').trim();
      if (txt) kesTopics.push(txt);
    });

    const rawOptions: string[] = [];
    if (inputKind === 'radio' || inputKind === 'checkbox') {
      block.find('label').each((_, el) => {
        const txt = $(el).text().replace(/\s+/g, ' ').trim();
        if (txt) rawOptions.push(txt);
      });
    }

    const imageFiles: string[] = [];
    let imgIdx = 0;
    for (const absUrl of rawImageSources) {
      imgIdx++;
      try {
        const { buffer, contentType } = await oracle.downloadAsset(absUrl);
        if (buffer.length < 1024) continue;

        const ext = guessImageExt(absUrl, contentType);
        const fileName = `${qid}_${imgIdx}${ext}`;
        const localPath = join(imagesDir, fileName);
        if (!existsSync(localPath)) {
          writeFileSync(localPath, buffer);
        }
        imageFiles.push(relative(DATA_DIR, localPath).replaceAll('\\', '/'));
      } catch (err) {
        console.warn(
          `  ⚠ Не удалось скачать картинку ${absUrl} для ${qid}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (plainText.length < 10 && imageFiles.length === 0) continue;

    results.push({
      sourceId: `fipi:${subject.slug}:${qid}`,
      subjectSlug: subject.slug,
      source: 'fipi',
      categoryNumber: null, // Точный номер КИМ определит Gemini в solve-gemini.ts
      kesTopics: [...new Set(kesTopics)].slice(0, 5),
      rawHtml,
      plainText,
      imageFiles,
      attachmentFiles: [],
      knownAnswers: null, // Ответ найдёт Gemini и подтвердит FipiOracle
      fipiMeta: {
        projId,
        qid,
        guid,
        inputKind,
        rawOptions: rawOptions.length > 0 ? rawOptions : undefined,
      },
    });
  }

  return results;
}

async function scrapeSubject(
  subject: SubjectSeed,
  opts: {
    limit: number;
    maxPages: number;
    delayMs: number;
    maxPerKes?: number;
    projOverride?: string;
  },
): Promise<void> {
  const projId = opts.projOverride ?? subject.fipiProjId;
  if (!projId) {
    console.log(`⏭ Пропускаем ${subject.slug}: нет fipiProjId.`);
    return;
  }

  const outFile = resolve(RAW_DIR, `${subject.slug}.json`);
  const existing = readJsonFile<RawExercise[]>(outFile, []);
  const byId = new Map<string, RawExercise>(existing.map((e) => [e.sourceId, e]));
  const countByKes = new Map<string, number>();
  for (const item of existing) {
    const kes = item.kesTopics[0] ?? '__unknown__';
    countByKes.set(kes, (countByKes.get(kes) ?? 0) + 1);
  }

  console.log(
    `\n=== ФИПИ: ${subject.name} (${subject.slug}) | уже собрано: ${byId.size} | цель: ${opts.limit}` +
      `${opts.maxPerKes ? ` (макс. ${opts.maxPerKes} на тему КЭС)` : ''} ===`,
  );

  if (byId.size >= opts.limit) {
    console.log('  ✓ Лимит уже набран, пропускаем.');
    return;
  }

  const oracle = new FipiOracle();
  await oracle.initSession(projId);

  for (let page = 0; page < opts.maxPages && byId.size < opts.limit; page++) {
    console.log(`  → Страница ${page + 1}/${opts.maxPages}...`);
    const html = await oracle.fetchQuestionsPage(projId, page);
    const parsed = await parseFipiPageHtml(html, subject, projId, oracle);

    if (parsed.length === 0) {
      if (page === 0) {
        console.warn(
          '  ⚠ На 1-й странице не найдено блоков `.qblock` с полями ввода.\n' +
            '    Проверь `projId` в catalog.ts (скопируй ?proj=... с https://ege.fipi.ru/bank/)\n' +
            '    или посмотри в DevTools, не изменился ли класс карточки задания.',
        );
      } else {
        console.log('  • Задания на страницах закончились.');
      }
      break;
    }

    let addedOnPage = 0;
    for (const item of parsed) {
      if (byId.size >= opts.limit) break;
      if (byId.has(item.sourceId)) continue;

      const kes = item.kesTopics[0] ?? '__unknown__';
      if (opts.maxPerKes && (countByKes.get(kes) ?? 0) >= opts.maxPerKes) {
        continue;
      }

      byId.set(item.sourceId, item);
      countByKes.set(kes, (countByKes.get(kes) ?? 0) + 1);
      addedOnPage++;
    }

    writeJsonFile(outFile, [...byId.values()]);
    console.log(
      `    +${addedOnPage} новых (всего ${byId.size}/${opts.limit}) → сохранено в data/raw/${subject.slug}.json`,
    );

    await sleep(opts.delayMs);
  }
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const subjectSlug = typeof args.subject === 'string' ? args.subject : null;
  const runAll = args.all === true;
  const limit = Number(args.limit ?? 40);
  const maxPages = Number(args.pages ?? 15);
  const delayMs = Number(args.delay ?? 1200);
  const maxPerKes =
    args['max-per-kes'] !== undefined ? Number(args['max-per-kes']) : undefined;
  const projOverride = typeof args.proj === 'string' ? args.proj : undefined;

  if (!subjectSlug && !runAll) {
    console.log('Укажи предмет или --all! Примеры:');
    console.log('  npm run parse:fipi -- --subject=math-prof --limit=40');
    console.log('  npm run parse:fipi -- --all --limit=30');
    console.log(
      'Доступные предметы ФИПИ:',
      EGE_CATALOG.filter((s) => s.source === 'fipi')
        .map((s) => s.slug)
        .join(', '),
    );
    process.exit(1);
  }

  const targets: SubjectSeed[] = runAll
    ? EGE_CATALOG.filter((s) => s.source === 'fipi')
    : [findSubjectInCatalog(subjectSlug!)].filter((s): s is SubjectSeed =>
        Boolean(s),
      );

  if (targets.length === 0) {
    console.error(`Предмет "${subjectSlug}" не найден в catalog.ts.`);
    process.exit(1);
  }

  for (const subject of targets) {
    await scrapeSubject(subject, {
      limit,
      maxPages,
      delayMs,
      maxPerKes,
      projOverride: targets.length === 1 ? projOverride : undefined,
    });
  }

  console.log('\nВыгрузка с ФИПИ завершена.');
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((err) => {
    console.error('Ошибка парсера ФИПИ:', err);
    process.exit(1);
  });
}
