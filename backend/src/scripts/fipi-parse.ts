/*
 * Запуск (из backend/):
 *   npm run parse:fipi -- --subject=physics --per-theme=2
 *   npm run parse:fipi -- --core --per-theme=2 --limit=120
 *   npm run parse:fipi -- --subject=russian --per-theme=2 --refresh
 *   npm run parse:fipi -- --subject=math-prof --flat --pages=10 --limit=60
 *   npm run parse:fipi -- --all --per-theme=2 --limit=80
 */

import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { Agent as HttpsAgent, request as httpsRequest } from 'node:https';
import { extname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  CORE_SUBJECT_SLUGS,
  EGE_CATALOG,
  findSubjectInCatalog,
  type SubjectSeed,
} from './catalog.js';
import {
  DATA_DIR,
  RAW_DIR,
  SHARED_USER_AGENT,
  type FipiInputKind,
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
const EXCLUDED_QKINDS = new Set(['ILI_STD_FULL']);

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

export interface FipiThemeInfo {
  code: string;
  label: string;
}

export interface FipiSessionMeta {
  csrfToken: string;
  themes: FipiThemeInfo[];
  leafThemes: FipiThemeInfo[];
  allowedQkinds: string[];
}

function mergeCookies(jar: Map<string, string>, setCookies: string[]): void {
  for (const raw of setCookies) {
    const pair = raw.split(';')[0]?.trim();
    if (!pair) continue;
    const eq = pair.indexOf('=');
    if (eq === -1) continue;
    const name = pair.slice(0, eq).trim();
    const val = pair.slice(eq + 1).trim();
    if (name) jar.set(name, val);
  }
}

function formatCookieJar(jar: Map<string, string>): string {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

function isCaptchaHtml(html: string): boolean {
  const lower = html.toLowerCase();
  return (
    lower.includes('g-recaptcha') ||
    lower.includes('smartcaptcha') ||
    lower.includes('введите код с картинки') ||
    lower.includes('подтвердите, что вы не робот') ||
    (lower.includes('captcha') && !lower.includes('qblock'))
  );
}

async function fipiRequestOnce(
  rawUrl: string,
  options: {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: string;
    cookieJar?: Map<string, string>;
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
  const cookieHeader = options.cookieJar
    ? formatCookieJar(options.cookieJar)
    : '';
  const headers: Record<string, string> = {
    'User-Agent': SHARED_USER_AGENT,
    ...options.headers,
    ...(cookieHeader ? { Cookie: cookieHeader } : {}),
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
        insecureHTTPParser: true,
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

  if (options.cookieJar && res.setCookies.length > 0) {
    mergeCookies(options.cookieJar, res.setCookies);
  }

  if ([301, 302, 303, 307, 308].includes(res.status) && res.location) {
    const nextUrl = new URL(res.location, parsed).toString();
    const switchToGet =
      res.status === 303 ||
      ((res.status === 301 || res.status === 302) && method === 'POST');
    const nextRes = await fipiRequestOnce(
      nextUrl,
      {
        method: switchToGet ? 'GET' : method,
        headers: options.headers,
        body: switchToGet ? undefined : options.body,
        cookieJar: options.cookieJar,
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

async function fipiRequest(
  rawUrl: string,
  options: {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: string;
    cookieJar?: Map<string, string>;
  } = {},
  maxAttempts = 3,
): Promise<FipiHttpResponse> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fipiRequestOnce(rawUrl, options);
      if (
        (res.status === 429 || res.status >= 500) &&
        attempt < maxAttempts
      ) {
        await sleep(attempt * 1500);
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        await sleep(attempt * 1500);
        continue;
      }
      throw err;
    }
  }
  throw lastErr ?? new Error(`Не удалось выполнить запрос к ${rawUrl}`);
}

export function serializeAnswerForFipi(
  meta: Pick<FipiQuestionMeta, 'inputKind' | 'optionCount'>,
  rawAnswer: string,
): string | null {
  const cleaned = rawAnswer
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .trim();
  if (!cleaned) return null;

  if (meta.inputKind === 'checkbox') {
    const count = meta.optionCount ?? 0;
    if (count > 0 && new RegExp(`^[01]{${count}}$`).test(cleaned)) {
      return cleaned;
    }
    const digits = cleaned.replace(/[\s,;]+/g, '');
    if (!/^[1-9]+$/.test(digits)) return null;

    const selected = new Set<number>();
    for (const ch of digits) {
      const idx = Number(ch);
      if (count > 0 && (idx < 1 || idx > count)) {
        return null;
      }
      selected.add(idx);
    }
    const total = count > 0 ? count : Math.max(...selected);
    let mask = '';
    for (let i = 1; i <= total; i++) {
      mask += selected.has(i) ? '1' : '0';
    }
    return mask;
  }

  if (meta.inputKind === 'select') {
    const digits = cleaned.replace(/[\s,;]+/g, '');
    return digits || null;
  }

  if (meta.inputKind === 'radio') {
    const m = cleaned.match(/\d+/);
    return m ? m[0] : cleaned;
  }

  return cleaned;
}

function parseIndexMeta(html: string): FipiSessionMeta {
  const $ = cheerio.load(html);
  const csrfToken =
    $('form#filters_request input[name="csrftoken"]').first().attr('value')?.trim() ||
    $('input[name="csrftoken"]').first().attr('value')?.trim() ||
    '';

  const themes: FipiThemeInfo[] = [];
  const seenThemes = new Set<string>();
  $('input[name="theme"]').each((_, el) => {
    const code = $(el).attr('value')?.trim();
    if (!code || seenThemes.has(code)) return;
    seenThemes.add(code);
    const label = $(el)
      .closest('label')
      .text()
      .replace(/\s+/g, ' ')
      .trim();
    themes.push({ code, label: label || code });
  });

  const dotted = themes.filter((t) => t.code.includes('.'));
  const leafThemes =
    dotted.length > 0
      ? dotted.filter(
          (t) =>
            !dotted.some(
              (other) =>
                other.code !== t.code && other.code.startsWith(`${t.code}.`),
            ),
        )
      : themes;

  const allowedQkinds: string[] = [];
  const seenKinds = new Set<string>();
  $('input[name="qkind"]').each((_, el) => {
    const val = $(el).attr('value')?.trim();
    if (!val || seenKinds.has(val) || EXCLUDED_QKINDS.has(val)) return;
    seenKinds.add(val);
    allowedQkinds.push(val);
  });

  return { csrfToken, themes, leafThemes, allowedQkinds };
}

export class FipiOracle {
  private readonly cookieJar = new Map<string, string>();
  private csrfToken = '';
  private sessionProjId = '';

  async initSession(projId: string): Promise<FipiSessionMeta> {
    const url = `${FIPI_BASE}index.php?proj=${encodeURIComponent(projId)}`;
    const res = await fipiRequest(url, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
      },
      cookieJar: this.cookieJar,
    });
    if (!res.ok) {
      throw new Error(`ФИПИ вернул HTTP ${res.status} на ${url}`);
    }
    const html = decodeFipiBody(res.body, res.contentType);
    if (isCaptchaHtml(html)) {
      throw new Error(
        'ФИПИ запросил проверку (CAPTCHA) на index.php. Останавливаем скрипт — прогресс сохранён.',
      );
    }

    const meta = parseIndexMeta(html);
    this.csrfToken = meta.csrfToken;
    this.sessionProjId = projId;
    return meta;
  }

  async applyFilter(
    projId: string,
    opts: {
      theme?: string;
      qkinds?: string[];
      pagesize?: number;
    },
  ): Promise<string> {
    if (!this.csrfToken || this.sessionProjId !== projId) {
      await this.initSession(projId);
    }

    const submit = async () => {
      const form = new URLSearchParams({
        search: '1',
        pagesize: String(opts.pagesize ?? 10),
        proj: projId,
        theme: opts.theme ?? '',
        qlevel: '',
        qkind: (opts.qkinds ?? []).join(','),
        qsstruct: '',
        qpos: '',
        qid: '',
        zid: '',
        solved: '',
        favorite: '',
        blind: '',
        ...(this.csrfToken ? { csrftoken: this.csrfToken } : {}),
      });

      return fipiRequest(`${FIPI_BASE}questions.php`, {
        method: 'POST',
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'Content-Type': 'application/x-www-form-urlencoded',
          Referer: `${FIPI_BASE}index.php?proj=${encodeURIComponent(projId)}`,
        },
        body: form.toString(),
        cookieJar: this.cookieJar,
      });
    };

    let res = await submit();
    if (res.status === 403) {
      await this.initSession(projId);
      res = await submit();
    }
    if (!res.ok) {
      throw new Error(
        `ФИПИ вернул HTTP ${res.status} при фильтрации (theme=${opts.theme ?? 'all'})`,
      );
    }

    const html = decodeFipiBody(res.body, res.contentType);
    if (isCaptchaHtml(html)) {
      throw new Error(
        'ФИПИ запросил проверку (CAPTCHA) при фильтрации. Останавливаем скрипт — прогресс сохранён.',
      );
    }
    this.refreshCsrfFromHtml(html);
    return html;
  }

  async fetchQuestionsPage(
    projId: string,
    page: number,
    pagesize = 10,
  ): Promise<string> {
    const url = `${FIPI_BASE}questions.php?proj=${encodeURIComponent(projId)}&page=${page}&pagesize=${pagesize}`;
    const res = await fipiRequest(url, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        Referer: `${FIPI_BASE}index.php?proj=${encodeURIComponent(projId)}`,
      },
      cookieJar: this.cookieJar,
    });

    if (!res.ok) {
      throw new Error(`ФИПИ вернул HTTP ${res.status} на странице ${page}`);
    }

    const html = decodeFipiBody(res.body, res.contentType);
    if (isCaptchaHtml(html)) {
      throw new Error(
        `ФИПИ запросил проверку (CAPTCHA) на странице ${page + 1}. Останавливаем скрипт — прогресс сохранён.`,
      );
    }
    this.refreshCsrfFromHtml(html);
    return html;
  }

  async downloadAsset(
    assetUrl: string,
  ): Promise<{ buffer: Buffer; contentType: string }> {
    const res = await fipiRequest(assetUrl, {
      headers: {
        Referer: FIPI_BASE,
      },
      cookieJar: this.cookieJar,
    });
    if (!res.ok) {
      throw new Error(
        `Не удалось скачать файл ${assetUrl} (HTTP ${res.status})`,
      );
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
    if (this.cookieJar.size === 0 || this.sessionProjId !== meta.projId) {
      await this.initSession(meta.projId);
    }

    const serialized = serializeAnswerForFipi(meta, answer);
    if (serialized === null) {
      return 'wrong';
    }

    const sendCheck = async () => {
      const checkUrl = `${FIPI_BASE}solve.php`;
      const csrf = this.csrfToken || meta.csrfToken;
      const body = new URLSearchParams({
        guid: meta.guid!,
        answer: serialized,
        ajax: '1',
        proj: meta.projId,
        ...(csrf ? { csrftoken: csrf } : {}),
      });

      return fipiRequest(checkUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
          Referer: `${FIPI_BASE}questions.php?proj=${encodeURIComponent(meta.projId)}`,
        },
        body: body.toString(),
        cookieJar: this.cookieJar,
      });
    };

    let res = await sendCheck();
    if (res.status === 403) {
      await this.initSession(meta.projId);
      res = await sendCheck();
    }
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

  private refreshCsrfFromHtml(html: string): void {
    const m = html.match(/name=["']csrftoken["']\s+value=["']([^"']+)["']/i);
    if (m?.[1]) {
      this.csrfToken = m[1];
    }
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
  if (contentType.includes('gif')) return '.gif';
  if (contentType.includes('svg')) return '.svg';
  return '.jpg';
}

function isUiIconUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('loading_spinner') ||
    lower.includes('/bank/img/') ||
    lower.includes('spacer.gif')
  );
}

function collectImageUrls(
  $: cheerio.CheerioAPI,
  container: cheerio.Cheerio<AnyNode>,
  out: Set<string>,
): void {
  container.find('script').each((_, el) => {
    const scriptBody = $(el).html() ?? '';
    for (const match of scriptBody.matchAll(
      /ShowPictureQ(?:BL)?\s*\(\s*['"]([^'"]+)['"]/gi,
    )) {
      const cleaned = match[1].replaceAll('. ', '.').trim();
      if (!cleaned) continue;
      try {
        const abs = new URL(cleaned, FIPI_ORIGIN).toString();
        if (!isUiIconUrl(abs)) out.add(abs);
      } catch {
        // ignore malformed relative url
      }
    }
  });

  container.find('img').each((_, el) => {
    const src = $(el).attr('src')?.trim();
    if (!src || src.startsWith('data:')) return;
    try {
      const abs = new URL(src, FIPI_BASE).toString();
      if (!isUiIconUrl(abs)) out.add(abs);
    } catch {
      // ignore
    }
  });
}

function extractDistractorOptions(
  $: cheerio.CheerioAPI,
  block: cheerio.Cheerio<AnyNode>,
): { textOptions: string[]; htmlOptions: string[] } {
  const textOptions: string[] = [];
  const htmlOptions: string[] = [];

  const distractorRows = block.find(
    'table.distractors-table tr.active-distractor',
  );
  const rows =
    distractorRows.length > 0
      ? distractorRows
      : block
          .find('table.distractors-table tr')
          .filter(
            (_, tr) =>
              $(tr).find('input[type="checkbox"], input[type="radio"]').length >
              0,
          );

  if (rows.length > 0) {
    rows.each((idx, tr) => {
      const tds = $(tr).children('td');
      let label = `${idx + 1})`;
      let contentCell: cheerio.Cheerio<AnyNode> | null = null;

      if (tds.length >= 3) {
        const rawLabel = tds
          .eq(1)
          .text()
          .replace(/\u00a0/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (rawLabel) label = rawLabel;
        contentCell = tds.eq(2).clone();
      } else if (tds.length === 2) {
        contentCell = tds.eq(1).clone();
      }

      if (!contentCell) return;
      contentCell.find('script, style, input, button').remove();
      const optHtml = (contentCell.html() ?? '').trim();
      const optText = contentCell
        .text()
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!optText && !optHtml) return;

      const normalizedLabel = label.endsWith(')') ? label : `${label})`;
      textOptions.push(`${normalizedLabel} ${optText}`);
      htmlOptions.push(`<li>${optHtml || optText}</li>`);
    });

    if (textOptions.length > 0) {
      return { textOptions, htmlOptions };
    }
  }

  block.find('label').each((idx, el) => {
    const clone = $(el).clone();
    clone.find('input, script, style').remove();
    const txt = clone
      .text()
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!txt) return;
    textOptions.push(`${idx + 1}) ${txt}`);
    htmlOptions.push(`<li>${(clone.html() ?? txt).trim()}</li>`);
  });

  return { textOptions, htmlOptions };
}

function extractSelectInfo(
  $: cheerio.CheerioAPI,
  block: cheerio.Cheerio<AnyNode>,
): { count: number; labels: string[] } {
  const selects = block.find('table.answer-table select, select[name^="ans"]');
  const labels: string[] = [];
  const headerRow = block.find('table.answer-table tr').first();
  if (headerRow.length > 0) {
    headerRow.children('td, th').each((_, td) => {
      const txt = $(td).text().replace(/\u00a0/g, ' ').trim();
      if (txt) labels.push(txt);
    });
  }
  return { count: selects.length, labels };
}

interface SharedPassage {
  html: string;
  text: string;
  imageUrls: string[];
}

export async function parseFipiPageHtml(
  html: string,
  subject: SubjectSeed,
  projId: string,
  oracle: FipiOracle,
  fallbackThemeLabel?: string,
): Promise<RawExercise[]> {
  const $ = cheerio.load(html);
  const results: RawExercise[] = [];

  const blocks = $('.qblock');
  if (blocks.length === 0) {
    return results;
  }

  const imagesDir = resolve(RAW_DIR, subject.slug, 'images');
  mkdirSync(imagesDir, { recursive: true });

  let currentPassage: SharedPassage | null = null;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks.eq(i);
    const blockId = (block.attr('id') ?? '').trim();
    const hasForm = block.find('form').length > 0;

    // Общий текст группы заданий (например, Русский №1-3 и №22-26, Физика)
    if (!blockId && !hasForm) {
      const passageImages = new Set<string>();
      collectImageUrls($, block, passageImages);
      const clone = block.clone();
      clone.find('script, style, .hint').remove();
      const passageHtml = (clone.html() ?? '').trim();
      const passageText = clone
        .text()
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (passageText.length >= 20 || passageImages.size > 0) {
        currentPassage = {
          html: passageHtml,
          text: passageText,
          imageUrls: [...passageImages],
        };
      }
      continue;
    }

    const radioInputs = block.find('input[type="radio"]');
    const checkboxInputs = block.find('input[type="checkbox"]');
    const selectInfo = extractSelectInfo($, block);
    const textInputs = block
      .find('input[type="text"], input:not([type])')
      .filter((_, el) => {
        const name = ($(el).attr('name') ?? '').toLowerCase();
        return name !== 'guid' && name !== 'csrftoken' && name !== 'chkcode';
      });

    let inputKind: FipiInputKind | null = null;
    if (radioInputs.length > 0) inputKind = 'radio';
    else if (checkboxInputs.length > 0) inputKind = 'checkbox';
    else if (selectInfo.count > 0) inputKind = 'select';
    else if (textInputs.length > 0) inputKind = 'text';

    if (!inputKind) {
      currentPassage = null;
      continue;
    }

    const infoBlock = block.next();
    const infoText = infoBlock.text().toLowerCase();
    if (infoText.includes('развернут')) {
      continue;
    }

    const groupBadge = infoBlock.find('.number-in-group-text').first().text().trim();
    const groupMatch = groupBadge.match(/\(([A-Za-z0-9]+)\)/);
    const groupId = groupMatch?.[1];
    const usePassage = Boolean(groupId && currentPassage);
    if (!groupId) {
      currentPassage = null;
    }

    const rawImageSources = new Set<string>();
    if (usePassage && currentPassage) {
      for (const u of currentPassage.imageUrls) rawImageSources.add(u);
    }
    collectImageUrls($, block, rawImageSources);

    const { textOptions, htmlOptions } =
      inputKind === 'checkbox' || inputKind === 'radio'
        ? extractDistractorOptions($, block)
        : { textOptions: [], htmlOptions: [] };

    const questionCell = block.find('td.cell_0').first();
    const contentSource =
      questionCell.length > 0 ? questionCell.clone() : block.clone();
    contentSource
      .find('script, style, button, input, select, .hint, .submit-outblock')
      .remove();

    const baseHtml = (contentSource.html() ?? '').trim();
    const baseText = contentSource
      .text()
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const htmlParts: string[] = [];
    const textParts: string[] = [];

    if (usePassage && currentPassage) {
      htmlParts.push(
        `<div class="fipi-shared-passage">${currentPassage.html}</div>`,
      );
      if (currentPassage.text) {
        textParts.push(`Текст:\n${currentPassage.text}`);
      }
    }

    if (baseHtml) htmlParts.push(baseHtml);
    if (baseText) textParts.push(baseText);

    if (htmlOptions.length > 0) {
      htmlParts.push(`<ol class="fipi-options">${htmlOptions.join('\n')}</ol>`);
      textParts.push(`Варианты ответа:\n${textOptions.join('\n')}`);
    }

    const rawHtml = htmlParts.join('\n\n').trim();
    const plainText = textParts.join('\n\n').trim();

    const canselectId = infoBlock.find('.canselect').first().text().trim();
    const rawIdAttr =
      canselectId ||
      blockId.replace(/^q/i, '') ||
      block.find('[data-qid]').attr('data-qid') ||
      '';
    const qidMatch = rawIdAttr.match(/[A-Za-z0-9]{5,12}/);
    const contentHash = createHash('sha256')
      .update(plainText || rawHtml)
      .digest('hex')
      .slice(0, 10);
    const qid = qidMatch ? qidMatch[0] : `h_${contentHash}`;

    const guid =
      block.find('input[name="guid"]').first().attr('value')?.trim() ??
      block.attr('data-guid')?.trim() ??
      undefined;
    const csrfToken =
      block.find('input[name="csrftoken"]').first().attr('value')?.trim() ??
      undefined;

    const kesTopics: string[] = [];
    infoBlock.find('td.param-row div').each((_, el) => {
      const txt = $(el).text().replace(/\s+/g, ' ').trim();
      if (txt) kesTopics.push(txt);
    });
    if (kesTopics.length === 0 && fallbackThemeLabel) {
      kesTopics.push(fallbackThemeLabel);
    }

    const optionCount =
      inputKind === 'checkbox'
        ? Math.max(checkboxInputs.length, textOptions.length)
        : inputKind === 'radio'
          ? Math.max(radioInputs.length, textOptions.length)
          : inputKind === 'select'
            ? selectInfo.count
            : undefined;

    const imageFiles: string[] = [];
    let imgIdx = 0;
    for (const absUrl of rawImageSources) {
      imgIdx++;
      try {
        const { buffer, contentType } = await oracle.downloadAsset(absUrl);
        if (buffer.length < 150) continue;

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
    if (
      (inputKind === 'checkbox' || inputKind === 'radio') &&
      textOptions.length === 0 &&
      imageFiles.length === 0
    ) {
      console.warn(
        `  ⚠ Пропуск ${qid}: ${inputKind}-задание без вариантов ответа и без картинки.`,
      );
      continue;
    }

    results.push({
      sourceId: `fipi:${subject.slug}:${qid}`,
      subjectSlug: subject.slug,
      source: 'fipi',
      categoryNumber: null, // Точный номер КИМ определит AI в solve-gemini.ts
      kesTopics: [...new Set(kesTopics)].slice(0, 6),
      rawHtml,
      plainText,
      imageFiles,
      attachmentFiles: [],
      knownAnswers: null,
      fipiMeta: {
        projId,
        qid,
        guid,
        csrfToken,
        inputKind,
        optionCount,
        rawOptions: textOptions.length > 0 ? textOptions : undefined,
        selectLabels:
          selectInfo.labels.length > 0 ? selectInfo.labels : undefined,
        groupId,
        hasSharedPassage: usePassage || undefined,
      },
    });
  }

  return results;
}

function mergeItemIntoMap(
  byId: Map<string, RawExercise>,
  item: RawExercise,
  refresh: boolean,
): boolean {
  const existing = byId.get(item.sourceId);
  if (existing && !refresh) return false;
  byId.set(item.sourceId, item);
  return !existing;
}

async function scrapeSubject(
  subject: SubjectSeed,
  opts: {
    limit: number;
    maxPages: number;
    startPage: number;
    delayMs: number;
    byThemes: boolean;
    perTheme: number;
    themeFilter?: Set<string>;
    maxPerKes?: number;
    refresh: boolean;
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
  const byId = new Map<string, RawExercise>(
    existing.map((e) => [e.sourceId, e]),
  );

  const countByKes = new Map<string, number>();
  for (const item of existing) {
    const kes = item.kesTopics[0] ?? '__unknown__';
    countByKes.set(kes, (countByKes.get(kes) ?? 0) + 1);
  }

  console.log(
    `\n=== ФИПИ: ${subject.name} (${subject.slug}) | режим: ${opts.byThemes ? `по темам КЭС (по ${opts.perTheme})` : 'постранично'} | уже: ${byId.size} | цель: ${opts.limit}${opts.refresh ? ' | REFRESH' : ''} ===`,
  );

  if (!opts.refresh && byId.size >= opts.limit) {
    console.log('  ✓ Лимит уже набран, пропускаем (добавь --limit или --refresh).');
    return;
  }

  const oracle = new FipiOracle();
  const sessionMeta = await oracle.initSession(projId);
  console.log(
    `  • Сессия открыта | тем КЭС: ${sessionMeta.leafThemes.length} (всего ${sessionMeta.themes.length}) | типов ответа: ${sessionMeta.allowedQkinds.length}`,
  );

  if (opts.byThemes && sessionMeta.leafThemes.length > 0) {
    const themesToScan = opts.themeFilter
      ? sessionMeta.themes.filter((t) => opts.themeFilter!.has(t.code))
      : sessionMeta.leafThemes;

    let totalAdded = 0;
    let totalUpdated = 0;

    for (let tIdx = 0; tIdx < themesToScan.length; tIdx++) {
      if (!opts.refresh && byId.size >= opts.limit) break;

      const theme = themesToScan[tIdx];
      const existingInTheme = [...byId.values()].filter((e) =>
        e.kesTopics.some(
          (k) =>
            k.startsWith(`${theme.code} `) ||
            k === theme.code ||
            k === theme.label,
        ),
      ).length;

      if (!opts.refresh && existingInTheme >= opts.perTheme) {
        continue;
      }

      console.log(
        `  → [${tIdx + 1}/${themesToScan.length}] КЭС ${theme.code}: ${theme.label.slice(0, 70)}`,
      );

      let pickedInTheme = opts.refresh ? 0 : existingInTheme;
      const pagesPerTheme = Math.max(1, Math.min(opts.maxPages, 3));

      for (let page = 0; page < pagesPerTheme; page++) {
        if (pickedInTheme >= opts.perTheme) break;
        if (!opts.refresh && byId.size >= opts.limit) break;

        let html: string;
        try {
          html =
            page === 0
              ? await oracle.applyFilter(projId, {
                  theme: theme.code,
                  qkinds: sessionMeta.allowedQkinds,
                })
              : await oracle.fetchQuestionsPage(projId, page);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('CAPTCHA')) throw err;
          console.warn(`    ⚠ Ошибка на теме ${theme.code} стр.${page + 1}: ${msg}`);
          break;
        }

        const parsed = await parseFipiPageHtml(
          html,
          subject,
          projId,
          oracle,
          theme.label,
        );
        if (parsed.length === 0) break;

        for (const item of parsed) {
          if (pickedInTheme >= opts.perTheme) break;
          if (!opts.refresh && byId.size >= opts.limit) break;

          const existedBefore = byId.has(item.sourceId);
          if (existedBefore && !opts.refresh) continue;

          const isNew = mergeItemIntoMap(byId, item, opts.refresh);
          if (isNew) totalAdded++;
          else if (existedBefore) totalUpdated++;
          pickedInTheme++;
        }

        await sleep(opts.delayMs);
      }

      writeJsonFile(outFile, [...byId.values()]);
    }

    console.log(
      `  ✓ Итог по ${subject.slug}: +${totalAdded} новых, обновлено ${totalUpdated}, всего в raw: ${byId.size}`,
    );
    return;
  }

  // Постраничный режим (--flat): всё равно отфильтровываем «Развёрнутый ответ» на сервере
  let firstPageHtml: string | null = null;
  if (sessionMeta.allowedQkinds.length > 0) {
    firstPageHtml = await oracle.applyFilter(projId, {
      qkinds: sessionMeta.allowedQkinds,
    });
  }

  for (
    let page = opts.startPage;
    page < opts.startPage + opts.maxPages &&
    (opts.refresh || byId.size < opts.limit);
    page++
  ) {
    console.log(`  → Страница ${page + 1}...`);
    const html =
      page === 0 && firstPageHtml !== null
        ? firstPageHtml
        : await oracle.fetchQuestionsPage(projId, page);
    const parsed = await parseFipiPageHtml(html, subject, projId, oracle);

    if (parsed.length === 0) {
      if (page === opts.startPage) {
        console.warn(
          '  ⚠ Не найдено блоков `.qblock` с кратким ответом/выбором.\n' +
            '    Проверь `projId` в catalog.ts или не выдал ли ФИПИ капчу.',
        );
      } else {
        console.log('  • Задания на страницах закончились.');
      }
      break;
    }

    let addedOnPage = 0;
    let updatedOnPage = 0;
    for (const item of parsed) {
      if (!opts.refresh && byId.size >= opts.limit) break;

      const existedBefore = byId.has(item.sourceId);
      if (existedBefore && !opts.refresh) continue;

      const kes = item.kesTopics[0] ?? '__unknown__';
      if (
        !existedBefore &&
        opts.maxPerKes &&
        (countByKes.get(kes) ?? 0) >= opts.maxPerKes
      ) {
        continue;
      }

      const isNew = mergeItemIntoMap(byId, item, opts.refresh);
      if (isNew) {
        countByKes.set(kes, (countByKes.get(kes) ?? 0) + 1);
        addedOnPage++;
      } else if (existedBefore) {
        updatedOnPage++;
      }
    }

    writeJsonFile(outFile, [...byId.values()]);
    console.log(
      `    +${addedOnPage} новых, ~${updatedOnPage} обновл. (всего ${byId.size}/${opts.limit}) → data/raw/${subject.slug}.json`,
    );

    await sleep(opts.delayMs);
  }
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const subjectSlug = typeof args.subject === 'string' ? args.subject : null;
  const runAll = args.all === true;
  const runCore = args.core === true;
  const byThemes = args.flat !== true;
  const perTheme = Number(args['per-theme'] ?? 2);
  const limit = Number(args.limit ?? (byThemes ? 250 : 60));
  const maxPages = Number(args.pages ?? (byThemes ? 2 : 15));
  const startPage = Number(args['start-page'] ?? 0);
  const delayMs = Number(args.delay ?? 800);
  const refresh = args.refresh === true;
  const maxPerKes =
    args['max-per-kes'] !== undefined ? Number(args['max-per-kes']) : undefined;
  const projOverride = typeof args.proj === 'string' ? args.proj : undefined;
  const themeFilter =
    typeof args.themes === 'string'
      ? new Set(
          args.themes
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        )
      : undefined;

  if (!subjectSlug && !runAll && !runCore) {
    console.log('Укажи предмет, --core или --all! Примеры:');
    console.log('  npm run parse:fipi -- --core --per-theme=2');
    console.log('  npm run parse:fipi -- --subject=russian --per-theme=2 --refresh');
    console.log('  npm run parse:fipi -- --subject=physics --flat --pages=10 --limit=60');
    console.log(
      'Доступные предметы ФИПИ:',
      EGE_CATALOG.filter((s) => s.source === 'fipi')
        .map((s) => s.slug)
        .join(', '),
    );
    process.exit(1);
  }

  let targets: SubjectSeed[];
  if (runAll) {
    targets = EGE_CATALOG.filter((s) => s.source === 'fipi');
  } else if (runCore) {
    const coreSet = new Set<string>(CORE_SUBJECT_SLUGS);
    targets = EGE_CATALOG.filter(
      (s) => s.source === 'fipi' && coreSet.has(s.slug),
    );
  } else {
    targets = [findSubjectInCatalog(subjectSlug!)].filter((s): s is SubjectSeed =>
      Boolean(s),
    );
  }

  if (targets.length === 0) {
    console.error(`Предмет "${subjectSlug}" не найден в catalog.ts.`);
    process.exit(1);
  }

  for (const subject of targets) {
    await scrapeSubject(subject, {
      limit,
      maxPages,
      startPage,
      delayMs,
      byThemes,
      perTheme,
      themeFilter,
      maxPerKes,
      refresh,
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
