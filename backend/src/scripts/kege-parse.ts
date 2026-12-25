/*
 * Запуск (из backend/):
 *   npm run parse:kege -- --per-number=5 --direct
 *   npm run parse:kege -- --per-number=5 --numbers=26,27 --direct
 *   npm run parse:kege -- --per-number=3 --numbers=1,4,5,7,8 --no-files --direct
 *   npm run parse:kege -- --reparse-local
 *   npm run parse:kege -- --per-number=5 --refresh --direct
 */

import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findSubjectInCatalog } from './catalog.js';
import {
  DATA_DIR,
  EXERCISES_DIR,
  RAW_DIR,
  SHARED_USER_AGENT,
  type RawExercise,
  type ReadyExercise,
  buildAcceptedAnswers,
  normalizeKegeKey,
  parseCliArgs,
  readJsonFile,
  sanitizeMarkdownContent,
  sleep,
  writeJsonFile,
} from './types.js';

const KEGE_ORIGIN = 'https://kompege.ru';
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_ATTACHMENT_EXTS = new Set([
  '.txt',
  '.csv',
  '.tsv',
  '.xlsx',
  '.xls',
  '.ods',
  '.docx',
  '.doc',
  '.odt',
  '.rtf',
  '.pdf',
  '.zip',
]);

interface KegeFileEntry {
  url: string;
  name?: string;
}

interface KegeTaskDto {
  taskId: number;
  number: number;
  text: string;
  key?: string | null;
  difficulty?: number;
  files?: KegeFileEntry[];
  comment?: string;
}

const DATA_IMAGE_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
};

async function fetchWithRetry(
  url: string,
  headers: Record<string, string>,
  maxAttempts = 3,
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(25_000),
      });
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
  throw lastErr ?? new Error(`Не удалось загрузить ${url}`);
}

function sanitizeLocalFileName(name: string, fallback: string): string {
  const base = basename(name.trim() || fallback);
  const ext = extname(base);
  const stem = base.slice(0, ext ? -ext.length : undefined);
  const safeStem = stem
    .replace(/[^a-zA-Z0-9А-Яа-яЁё._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, '').toLowerCase();
  return `${safeStem || 'file'}${safeExt}`;
}

function saveDataUrlImage(
  dataUrl: string,
  destDir: string,
  fallbackBaseName: string,
): string | null {
  const match = dataUrl
    .trim()
    .match(
      /^data:(image\/[a-z0-9.+-]+)(?:;charset=[^;,]+)?(;base64)?,([\s\S]+)$/i,
    );
  if (!match) return null;

  const mime = match[1].toLowerCase();
  const isBase64 = Boolean(match[2]);
  const payload = match[3];
  const ext = DATA_IMAGE_EXT[mime] ?? '.png';

  const buf = isBase64
    ? Buffer.from(payload.replace(/\s+/g, ''), 'base64')
    : Buffer.from(decodeURIComponent(payload), 'utf-8');
  if (buf.length === 0) return null;

  mkdirSync(destDir, { recursive: true });
  const safeBase = fallbackBaseName
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_');
  const localPath = join(destDir, `${safeBase}${ext}`);

  if (!existsSync(localPath)) {
    writeFileSync(localPath, buf);
  }
  return relative(DATA_DIR, localPath).replaceAll('\\', '/');
}

async function downloadKegeAsset(
  rawUrl: string,
  destDir: string,
  opts: {
    taskId: number;
    preferredName?: string;
    fallbackName: string;
    isAttachment?: boolean;
  },
): Promise<{ path: string } | { error: string }> {
  if (rawUrl.trim().toLowerCase().startsWith('data:image/')) {
    const saved = saveDataUrlImage(rawUrl, destDir, opts.fallbackName);
    return saved
      ? { path: saved }
      : { error: 'не удалось декодировать data:image' };
  }

  try {
    const absUrl = new URL(rawUrl, KEGE_ORIGIN).toString();
    const res = await fetchWithRetry(absUrl, {
      'User-Agent': SHARED_USER_AGENT,
      Referer: KEGE_ORIGIN,
    });
    if (!res.ok) {
      return { error: `HTTP ${res.status} при скачивании ${absUrl}` };
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) {
      return { error: `пустой файл ${absUrl}` };
    }

    const urlName = basename(absUrl.split('?')[0] ?? '');
    const desiredName = opts.preferredName?.trim() || urlName || opts.fallbackName;
    const cleanName = sanitizeLocalFileName(desiredName, opts.fallbackName);

    if (opts.isAttachment) {
      const ext = extname(cleanName).toLowerCase();
      if (!ALLOWED_ATTACHMENT_EXTS.has(ext)) {
        return {
          error: `неподдерживаемое расширение вложения "${ext || '(без расширения)'}" (${cleanName})`,
        };
      }
      if (buf.length > MAX_ATTACHMENT_BYTES) {
        return {
          error: `файл ${cleanName} превышает 10 МБ (${(buf.length / (1024 * 1024)).toFixed(2)} МБ)`,
        };
      }
    }

    mkdirSync(destDir, { recursive: true });
    const prefixedName = cleanName.startsWith(`${opts.taskId}__`)
      ? cleanName
      : `${opts.taskId}__${cleanName}`;
    const localPath = join(destDir, prefixedName);

    if (!existsSync(localPath)) {
      writeFileSync(localPath, buf);
    }
    return { path: relative(DATA_DIR, localPath).replaceAll('\\', '/') };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function convertMathJaxDelimiters(text: string): string {
  return text
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, inner: string) => {
      const trimmed = inner.trim();
      return trimmed ? `\n\n$$${trimmed}$$\n\n` : '';
    })
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, inner: string) => {
      const trimmed = inner.trim();
      return trimmed ? `$${trimmed}$` : '';
    });
}

function wrapPreservingSpaces(raw: string, prefix: string, suffix: string): string {
  const normalized = raw.replace(/\u00a0/g, ' ');
  const trimmed = normalized.trim();
  if (!trimmed) return normalized.length > 0 ? ' ' : '';
  const lead = /^\s/.test(normalized) ? ' ' : '';
  const trail = /\s$/.test(normalized) ? ' ' : '';
  return `${lead}${prefix}${trimmed}${suffix}${trail}`;
}

function extractCodeBlocks(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>,
  codeBlocks: string[],
): void {
  root.find('pre').each((_, el) => {
    const txt = $(el).text().replace(/\u00a0/g, ' ').replace(/\r\n/g, '\n').trim();
    if (!txt) {
      $(el).remove();
      return;
    }
    const token = `@@KEGE_CODE_${codeBlocks.length}@@`;
    codeBlocks.push(`\n\`\`\`\n${txt}\n\`\`\`\n`);
    $(el).replaceWith(token);
  });

  root.find('code').each((_, el) => {
    const txt = $(el).text().replace(/\u00a0/g, ' ').replace(/\r\n/g, '\n');
    const trimmed = txt.trim();
    if (!trimmed) {
      $(el).remove();
      return;
    }
    const token = `@@KEGE_CODE_${codeBlocks.length}@@`;
    if (trimmed.includes('\n')) {
      codeBlocks.push(`\n\`\`\`\n${trimmed}\n\`\`\`\n`);
      $(el).replaceWith(token);
    } else {
      const escaped = trimmed.replaceAll('`', '\\`');
      codeBlocks.push(wrapPreservingSpaces(txt, '`', '`').replace(trimmed, escaped));
      $(el).replaceWith(token);
    }
  });
}

function applyInlineFormatting(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>,
  codeBlocks: string[],
): void {
  extractCodeBlocks($, root, codeBlocks);

  root.find('sub').each((_, el) => {
    const txt = $(el).text().replace(/\u00a0/g, ' ').trim();
    if (!txt) {
      $(el).remove();
      return;
    }
    $(el).replaceWith(`_{${txt}}`);
  });

  root.find('sup').each((_, el) => {
    const txt = $(el).text().replace(/\u00a0/g, ' ').trim();
    if (!txt) {
      $(el).remove();
      return;
    }
    $(el).replaceWith(`^{${txt}}`);
  });

  // Сначала em/i (внутренний уровень), затем strong/b, чтобы <b><i>x</i></b> -> ***x***
  const emNodes = root.find('em, i').toArray().reverse();
  for (const el of emNodes) {
    const raw = $(el).text();
    const wrapped = wrapPreservingSpaces(raw, '*', '*');
    $(el).replaceWith(wrapped);
  }

  const strongNodes = root.find('strong, b').toArray().reverse();
  for (const el of strongNodes) {
    const raw = $(el).text();
    const wrapped = wrapPreservingSpaces(raw, '**', '**');
    $(el).replaceWith(wrapped);
  }
}

function wrapStandaloneScriptsInMath(text: string): string {
  const parts = text.split(
    /(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$|@@KEGE_CODE_\d+@@)/g,
  );
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      return part.replace(
        /(^|[^A-Za-zА-Яа-яЁё0-9_$])([A-Za-zА-Яа-яЁё0-9]+)((?:[_^]\{[^{}]+\})+)/g,
        (_, lead: string, base: string, scripts: string) =>
          `${lead}$${base}${scripts}$`,
      );
    })
    .join('');
}

type TableAlign = 'left' | 'center' | 'right' | null;

function detectCellAlign($cell: cheerio.Cheerio<Element>): TableAlign {
  const style = ($cell.attr('style') ?? '').toLowerCase();
  const alignAttr = ($cell.attr('align') ?? '').toLowerCase();
  const match = style.match(/text-align\s*:\s*(left|center|right)/);
  const value = match?.[1] ?? alignAttr;
  if (value === 'center' || value === 'left' || value === 'right') {
    return value;
  }
  return null;
}

function tableToMarkdown($: cheerio.CheerioAPI, tableEl: Element): string {
  const rows: string[][] = [];
  const colAligns: TableAlign[] = [];
  const activeRowspans = new Map<number, { remaining: number; value: string }>();

  const trElements = $(tableEl)
    .find('tr')
    .toArray()
    .filter((tr) => $(tr).closest('table')[0] === tableEl);

  for (const tr of trElements) {
    const row: string[] = [];
    const cells = $(tr).children('th, td').toArray();

    const fillPendingRowspans = () => {
      while (activeRowspans.has(row.length)) {
        const span = activeRowspans.get(row.length)!;
        row.push('');
        if (span.remaining <= 1) activeRowspans.delete(row.length - 1);
        else span.remaining--;
      }
    };

    for (const cell of cells) {
      fillPendingRowspans();

      const $cell = $(cell);
      const colIdx = row.length;
      if (!colAligns[colIdx]) {
        colAligns[colIdx] = detectCellAlign($cell);
      }

      const $clone = cheerio.load(`<div>${$cell.html() ?? ''}</div>`);
      const $root = $clone('div').first();
      $root.find('br').replaceWith(' ');
      const cellCodeBlocks: string[] = [];
      applyInlineFormatting($clone, $root, cellCodeBlocks);

      let cellText = $root
        .text()
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      cellText = wrapStandaloneScriptsInMath(convertMathJaxDelimiters(cellText));
      for (let c = 0; c < cellCodeBlocks.length; c++) {
        cellText = cellText.replace(
          `@@KEGE_CODE_${c}@@`,
          cellCodeBlocks[c].replace(/\n+/g, ' ').trim(),
        );
      }
      cellText = cellText.replace(/\|/g, '\\|');

      const colspan = Math.max(1, Number($cell.attr('colspan') ?? 1) || 1);
      const rowspan = Math.max(1, Number($cell.attr('rowspan') ?? 1) || 1);

      row.push(cellText);
      if (rowspan > 1) {
        activeRowspans.set(colIdx, { remaining: rowspan - 1, value: cellText });
      }
      for (let extra = 1; extra < colspan; extra++) {
        const extraCol = row.length;
        row.push('');
        if (rowspan > 1) {
          activeRowspans.set(extraCol, { remaining: rowspan - 1, value: '' });
        }
      }
    }

    fillPendingRowspans();
    if (row.length > 0) {
      rows.push(row);
    }
  }

  if (rows.length === 0) return '';

  const colCount = Math.max(...rows.map((r) => r.length));
  const padded = rows.map((r) => {
    const copy = [...r];
    while (copy.length < colCount) copy.push('');
    return copy;
  });

  const formatRow = (cells: string[]) =>
    `| ${cells.map((c) => (c.length > 0 ? c : ' ')).join(' | ')} |`;

  const separator = `| ${Array.from({ length: colCount }, (_, i) => {
    const align = colAligns[i];
    if (align === 'center') return ':---:';
    if (align === 'right') return '---:';
    if (align === 'left') return ':---';
    return '---';
  }).join(' | ')} |`;

  return [formatRow(padded[0]), separator, ...padded.slice(1).map(formatRow)].join(
    '\n',
  );
}

export function htmlToBasicMarkdown(html: string): {
  markdown: string;
  imageUrls: string[];
} {
  const $ = cheerio.load(`<div id="__kege_root__">${html}</div>`);
  const $root = $('#__kege_root__');
  const imageUrls: string[] = [];

  $root.find('img').each((_, el) => {
    const src = $(el).attr('src')?.trim();
    if (src) imageUrls.push(src);
    $(el).remove();
  });

  const tableBlocks: string[] = [];
  $root.find('table').each((_, tableEl) => {
    if ($(tableEl).parents('table').length > 0) return;
    const mdTable = tableToMarkdown($, tableEl);
    if (!mdTable) {
      $(tableEl).remove();
      return;
    }
    const token = `@@KEGE_TABLE_${tableBlocks.length}@@`;
    tableBlocks.push(mdTable);
    $(tableEl).replaceWith(`\n\n${token}\n\n`);
  });

  $root.find('br').replaceWith('\n');
  const codeBlocks: string[] = [];
  applyInlineFormatting($, $root, codeBlocks);

  $root.find('ol').each((_, olEl) => {
    let idx = 1;
    $(olEl)
      .children('li')
      .each((__, liEl) => {
        const txt = $(liEl).text().replace(/\u00a0/g, ' ').trim();
        $(liEl).replaceWith(txt ? `${idx++}. ${txt}\n` : '');
      });
  });

  $root.find('li').each((_, el) => {
    const txt = $(el).text().replace(/\u00a0/g, ' ').trim();
    $(el).replaceWith(txt ? `- ${txt}\n` : '');
  });

  $root.find('p, div, tr').each((_, el) => {
    if (el === $root[0]) return;
    $(el).append('\n');
  });

  let markdown = $root
    .text()
    .replace(/\u00a0/g, ' ')
    .replace(/\r\n/g, '\n');

  markdown = wrapStandaloneScriptsInMath(convertMathJaxDelimiters(markdown));

  for (let i = 0; i < codeBlocks.length; i++) {
    markdown = markdown.replace(`@@KEGE_CODE_${i}@@`, codeBlocks[i]);
  }
  for (let i = 0; i < tableBlocks.length; i++) {
    markdown = markdown.replace(`@@KEGE_TABLE_${i}@@`, tableBlocks[i]);
  }

  markdown = sanitizeMarkdownContent(markdown);
  return { markdown, imageUrls };
}

function mapKegeDifficulty(diff?: number): ReadyExercise['difficulty'] {
  if (diff === 0) return 'EASY';
  if (diff === 2) return 'HARD';
  if (diff !== undefined && diff >= 3) return 'EXTREME';
  return 'AVERAGE';
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const perNumber = Number(args['per-number'] ?? 5);
  const delayMs = Number(args.delay ?? 500);
  const skipFiles = args['no-files'] === true;
  const directToReady = args.direct === true;
  const refresh = args.refresh === true;
  const reparseLocal = args['reparse-local'] === true;

  const subject = findSubjectInCatalog('informatics');
  if (!subject) throw new Error('Предмет informatics не найден в catalog.ts');

  const targetNumbers =
    typeof args.numbers === 'string'
      ? args.numbers
          .split(',')
          .map((n) => Number(n.trim()))
          .filter((n) => Number.isInteger(n) && n > 0)
      : subject.categories.map((c) => c.number);

  const rawFile = resolve(RAW_DIR, 'informatics.json');
  const readyFile = resolve(EXERCISES_DIR, 'informatics.json');
  const imagesDir = resolve(RAW_DIR, 'informatics', 'images');
  const filesDir = resolve(RAW_DIR, 'informatics', 'files');

  const rawList = readJsonFile<RawExercise[]>(rawFile, []);
  const rawById = new Map(rawList.map((e) => [e.sourceId, e]));

  const readyList = readJsonFile<ReadyExercise[]>(readyFile, []);
  const readyById = new Map(readyList.map((e) => [e.sourceId, e]));

  if (reparseLocal) {
    console.log(
      `=== КЕГЭ (оффлайн-пересборка из rawHtml) | записей: ${rawList.length} ===`,
    );
    let extractedDataImages = 0;
    let updatedReady = 0;

    for (const raw of rawList) {
      const taskId = raw.sourceId.split(':').pop() ?? 'task';
      const { markdown, imageUrls } = htmlToBasicMarkdown(raw.rawHtml ?? '');
      if (markdown.length >= 15) {
        raw.plainText = markdown;
      }

      const dataImgPrefix = `${taskId}_img_`;
      const existingUrlFiles = raw.imageFiles.filter(
        (f) =>
          !basename(f).startsWith(dataImgPrefix) &&
          existsSync(resolve(DATA_DIR, f)),
      );
      let urlCursor = 0;
      const nextImages: string[] = [];

      for (let i = 0; i < imageUrls.length; i++) {
        const src = imageUrls[i];
        if (src.trim().toLowerCase().startsWith('data:image/')) {
          const saved = saveDataUrlImage(
            src,
            imagesDir,
            `${taskId}_img_${i + 1}`,
          );
          if (saved) {
            nextImages.push(saved);
            if (!raw.imageFiles.includes(saved)) extractedDataImages++;
          }
        } else if (existingUrlFiles[urlCursor]) {
          nextImages.push(existingUrlFiles[urlCursor++]);
        }
      }

      if (nextImages.length > 0) {
        raw.imageFiles = nextImages;
      }

      const ready = readyById.get(raw.sourceId);
      if (ready) {
        const prevCount = ready.imageFiles?.length ?? (ready.imageFile ? 1 : 0);
        if (raw.imageFiles.length > 0 && prevCount !== raw.imageFiles.length) {
          ready.imageFiles = [...raw.imageFiles];
          ready.imageFile = raw.imageFiles[0] ?? null;
          updatedReady++;
        } else if (!ready.imageFile && raw.imageFiles[0]) {
          ready.imageFile = raw.imageFiles[0];
          ready.imageFiles = [...raw.imageFiles];
          updatedReady++;
        }
        if (directToReady && !ready.explanation && markdown.length >= 15) {
          ready.content = markdown;
        }
      } else if (
        directToReady &&
        raw.categoryNumber !== null &&
        raw.knownAnswers?.length
      ) {
        readyById.set(raw.sourceId, {
          sourceId: raw.sourceId,
          subjectSlug: 'informatics',
          categoryNumber: raw.categoryNumber,
          type: 'SHORT_ANSWER',
          content: raw.plainText,
          imageFile: raw.imageFiles[0] ?? null,
          imageFiles: [...raw.imageFiles],
          attachmentFiles: raw.attachmentFiles,
          acceptedAnswers: raw.knownAnswers,
          options: [],
          explanation: null,
          difficulty: raw.difficulty ?? 'AVERAGE',
          verified: true,
        });
        updatedReady++;
      }
    }

    writeJsonFile(rawFile, [...rawById.values()]);
    if (readyById.size > 0) {
      writeJsonFile(readyFile, [...readyById.values()]);
    }

    console.log(
      `Готово! Извлечено data:image картинок: ${extractedDataImages}, обновлено записей в exercises: ${updatedReady}`,
    );
    return;
  }

  console.log(
    `=== КЕГЭ (Информатика) | по ${perNumber} заданий на номер | номеров: ${targetNumbers.length} ===`,
  );

  for (const num of targetNumbers) {
    console.log(`\n→ Номер №${num}...`);
    const url = `${KEGE_ORIGIN}/api/v1/task/number/${num}`;

    let res: Response;
    try {
      res = await fetchWithRetry(url, {
        'User-Agent': SHARED_USER_AGENT,
        Accept: 'application/json',
      });
    } catch (err) {
      console.warn(
        `  ⚠ Сетевая ошибка на ${url}: ${err instanceof Error ? err.message : String(err)}, пропускаем №${num}`,
      );
      await sleep(delayMs);
      continue;
    }

    if (!res.ok) {
      console.warn(`  ⚠ HTTP ${res.status} на ${url}, пропускаем номер ${num}`);
      await sleep(delayMs);
      continue;
    }

    const payload: unknown = await res.json();
    if (!Array.isArray(payload)) {
      console.warn(`  ⚠ Неожиданный формат ответа API на ${url}, пропускаем.`);
      await sleep(delayMs);
      continue;
    }

    const tasks = payload as KegeTaskDto[];
    let picked = 0;

    for (const task of tasks) {
      if (picked >= perNumber) break;

      const key = typeof task.key === 'string' ? normalizeKegeKey(task.key) : '';
      if (!key) continue;

      const files = Array.isArray(task.files) ? task.files : [];
      if (skipFiles && files.length > 0) continue;

      const sourceId = `kege:informatics:${task.taskId}`;
      if (
        !refresh &&
        rawById.has(sourceId) &&
        (!directToReady || readyById.has(sourceId))
      ) {
        picked++;
        continue;
      }

      const { markdown, imageUrls } = htmlToBasicMarkdown(task.text ?? '');
      if (markdown.length < 15) continue;

      const imageFiles: string[] = [];
      let assetFailed = false;
      for (let i = 0; i < imageUrls.length; i++) {
        const resImg = await downloadKegeAsset(imageUrls[i], imagesDir, {
          taskId: task.taskId,
          fallbackName: `${task.taskId}_img_${i + 1}.png`,
        });
        if ('error' in resImg) {
          console.warn(
            `  ⚠ Пропуск ${sourceId}: не скачалась картинка #${i + 1} (${resImg.error})`,
          );
          assetFailed = true;
          break;
        }
        imageFiles.push(resImg.path);
      }
      if (assetFailed) continue;

      const attachmentFiles: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const fallback = `file_${i + 1}${extname(f.name ?? f.url) || '.txt'}`;
        const resFile = await downloadKegeAsset(f.url, filesDir, {
          taskId: task.taskId,
          preferredName: f.name,
          fallbackName: fallback,
          isAttachment: true,
        });
        if ('error' in resFile) {
          console.warn(
            `  ⚠ Пропуск ${sourceId}: проблема с вложением #${i + 1} (${resFile.error})`,
          );
          assetFailed = true;
          break;
        }
        attachmentFiles.push(resFile.path);
      }
      if (assetFailed) continue;

      const acceptedAnswers = buildAcceptedAnswers(key);
      if (acceptedAnswers.length === 0) continue;
      const difficulty = mapKegeDifficulty(task.difficulty);

      rawById.set(sourceId, {
        sourceId,
        subjectSlug: 'informatics',
        source: 'kege',
        categoryNumber: num,
        kesTopics: task.comment ? [task.comment] : [],
        rawHtml: task.text ?? '',
        plainText: markdown,
        imageFiles,
        attachmentFiles,
        knownAnswers: acceptedAnswers,
        difficulty,
      });

      if (directToReady) {
        readyById.set(sourceId, {
          sourceId,
          subjectSlug: 'informatics',
          categoryNumber: num,
          type: 'SHORT_ANSWER',
          content: markdown,
          imageFile: imageFiles[0] ?? null,
          imageFiles,
          attachmentFiles,
          acceptedAnswers,
          options: [],
          explanation: null,
          difficulty,
          verified: true,
        });
      }

      picked++;
    }

    writeJsonFile(rawFile, [...rawById.values()]);
    if (directToReady) {
      writeJsonFile(readyFile, [...readyById.values()]);
    }

    console.log(`  ✓ №${num}: собрано ${picked}/${perNumber}`);
    await sleep(delayMs);
  }

  console.log(`\nГотово! Сырых заданий: ${rawById.size}`);
  if (directToReady) {
    console.log(
      `Готовых к импорту (без AI): ${readyById.size} → data/exercises/informatics.json`,
    );
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((err) => {
    console.error('Ошибка парсера КЕГЭ:', err);
    process.exit(1);
  });
}
