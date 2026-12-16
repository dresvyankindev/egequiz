/*
 * Запуск (из backend/):
 *   npm run parse:kege -- --per-number=5 --direct
 *   npm run parse:kege -- --per-number=3 --numbers=1,4,5,7,8 --no-files --direct
 *   npm run parse:kege -- --reparse-local
 *   npm run parse:kege -- --per-number=5 --refresh --direct
 */

import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';
import { findSubjectInCatalog } from './catalog.js';
import {
  DATA_DIR,
  EXERCISES_DIR,
  RAW_DIR,
  type RawExercise,
  type ReadyExercise,
  buildAcceptedAnswers,
  parseCliArgs,
  readJsonFile,
  sleep,
  writeJsonFile,
} from './types.js';

const KEGE_ORIGIN = 'https://kompege.ru';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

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

function saveDataUrlImage(
  dataUrl: string,
  destDir: string,
  fallbackBaseName: string,
): string | null {
  const match = dataUrl
    .trim()
    .match(/^data:(image\/[a-z0-9.+-]+)(?:;charset=[^;,]+)?(;base64)?,([\s\S]+)$/i);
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
  fallbackName: string,
): Promise<string | null> {
  if (rawUrl.trim().toLowerCase().startsWith('data:image/')) {
    return saveDataUrlImage(rawUrl, destDir, fallbackName);
  }

  try {
    const absUrl = new URL(rawUrl, KEGE_ORIGIN).toString();
    const res = await fetch(absUrl, {
      headers: { 'User-Agent': USER_AGENT, Referer: KEGE_ORIGIN },
    });
    if (!res.ok) return null;

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) return null;

    mkdirSync(destDir, { recursive: true });
    const urlName = basename(absUrl.split('?')[0] ?? '') || fallbackName;
    const safeName = urlName.replace(/[^a-zA-Z0-9._-]+/g, '_');
    const localPath = join(destDir, safeName);

    if (!existsSync(localPath)) {
      writeFileSync(localPath, buf);
    }
    return relative(DATA_DIR, localPath).replaceAll('\\', '/');
  } catch {
    return null;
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

function applyInlineFormatting($: cheerio.CheerioAPI, root: cheerio.Cheerio<AnyNode>): void {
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

  root.find('strong, b').each((_, el) => {
    const txt = $(el).text().replace(/\u00a0/g, ' ').trim();
    if (txt) $(el).replaceWith(`**${txt}**`);
    else $(el).remove();
  });

  root.find('em, i').each((_, el) => {
    const txt = $(el).text().replace(/\u00a0/g, ' ').trim();
    if (txt) $(el).replaceWith(`*${txt}*`);
    else $(el).remove();
  });

  root.find('code, pre').each((_, el) => {
    const txt = $(el).text().replace(/\u00a0/g, ' ');
    if (!txt.trim()) {
      $(el).remove();
      return;
    }
    if (txt.includes('\n')) $(el).replaceWith(`\n\`\`\`\n${txt.trim()}\n\`\`\`\n`);
    else $(el).replaceWith(`\`${txt.trim()}\``);
  });
}

function wrapStandaloneScriptsInMath(text: string): string {
  const parts = text.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      return part.replace(
        /\b([A-Za-z0-9]+)([_^]\{[^{}]+\})/g,
        (_, base: string, script: string) => `$${base}${script}$`,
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

  const trElements = $(tableEl)
    .find('tr')
    .toArray()
    .filter((tr) => $(tr).closest('table')[0] === tableEl);

  for (const tr of trElements) {
    const row: string[] = [];
    const cells = $(tr).children('th, td').toArray();

    for (const cell of cells) {
      const $cell = $(cell);
      const colIdx = row.length;
      if (!colAligns[colIdx]) {
        colAligns[colIdx] = detectCellAlign($cell);
      }

      const $clone = cheerio.load(`<div>${$cell.html() ?? ''}</div>`);
      const $root = $clone('div').first();
      $root.find('br').replaceWith(' ');
      applyInlineFormatting($clone, $root);

      let cellText = $root
        .text()
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      cellText = wrapStandaloneScriptsInMath(convertMathJaxDelimiters(cellText));
      cellText = cellText.replace(/\|/g, '\\|');

      const colspan = Math.max(1, Number($cell.attr('colspan') ?? 1) || 1);
      row.push(cellText);
      for (let extra = 1; extra < colspan; extra++) {
        row.push('');
      }
    }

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

  return [formatRow(padded[0]), separator, ...padded.slice(1).map(formatRow)].join('\n');
}

function htmlToBasicMarkdown(html: string): { markdown: string; imageUrls: string[] } {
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
  applyInlineFormatting($, $root);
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

  for (let i = 0; i < tableBlocks.length; i++) {
    markdown = markdown.replace(`@@KEGE_TABLE_${i}@@`, tableBlocks[i]);
  }

  markdown = markdown
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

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
  const delayMs = Number(args.delay ?? 700);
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
    let updatedReadyImages = 0;

    for (const raw of rawList) {
      const taskId = raw.sourceId.split(':').pop() ?? 'task';
      const { markdown, imageUrls } = htmlToBasicMarkdown(raw.rawHtml ?? '');
      if (markdown.length >= 15) {
        raw.plainText = markdown;
      }

      const nextImages: string[] = [];
      let existingUrlIdx = 0;
      const existingNonData = raw.imageFiles.filter((f) => existsSync(resolve(DATA_DIR, f)));

      for (let i = 0; i < imageUrls.length; i++) {
        const src = imageUrls[i];
        if (src.trim().toLowerCase().startsWith('data:image/')) {
          const saved = saveDataUrlImage(src, imagesDir, `${taskId}_img_${i + 1}`);
          if (saved) {
            nextImages.push(saved);
            if (!raw.imageFiles.includes(saved)) extractedDataImages++;
          }
        } else if (existingNonData[existingUrlIdx]) {
          nextImages.push(existingNonData[existingUrlIdx++]);
        }
      }

      if (nextImages.length > 0) {
        raw.imageFiles = nextImages;
      }

      const ready = readyById.get(raw.sourceId);
      if (ready && !ready.imageFile && raw.imageFiles[0]) {
        ready.imageFile = raw.imageFiles[0];
        updatedReadyImages++;
      } else if (directToReady && !ready && raw.categoryNumber !== null && raw.knownAnswers?.length) {
        readyById.set(raw.sourceId, {
          sourceId: raw.sourceId,
          subjectSlug: 'informatics',
          categoryNumber: raw.categoryNumber,
          type: 'SHORT_ANSWER',
          content: raw.plainText,
          imageFile: raw.imageFiles[0] ?? null,
          attachmentFiles: raw.attachmentFiles,
          acceptedAnswers: raw.knownAnswers,
          options: [],
          explanation: null,
          difficulty: 'AVERAGE',
          verified: true,
        });
      }
    }

    writeJsonFile(rawFile, [...rawById.values()]);
    if (readyById.size > 0) {
      writeJsonFile(readyFile, [...readyById.values()]);
    }

    console.log(
      `Готово! Извлечено data:image картинок: ${extractedDataImages}, дополнено imageFile в exercises: ${updatedReadyImages}`,
    );
    return;
  }

  console.log(
    `=== КЕГЭ (Информатика) | по ${perNumber} заданий на номер | номеров: ${targetNumbers.length} ===`,
  );

  for (const num of targetNumbers) {
    console.log(`\n→ Номер №${num}...`);
    const url = `${KEGE_ORIGIN}/api/v1/task/number/${num}`;

    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    });
    if (!res.ok) {
      console.warn(`  ⚠ HTTP ${res.status} на ${url}, пропускаем номер ${num}`);
      await sleep(delayMs);
      continue;
    }

    const tasks = (await res.json()) as KegeTaskDto[];
    let picked = 0;

    for (const task of tasks) {
      if (picked >= perNumber) break;

      const key = typeof task.key === 'string' ? task.key.trim() : '';
      if (!key) continue;

      const files = Array.isArray(task.files) ? task.files : [];
      if (skipFiles && files.length > 0) continue;

      const normalizedKey = key.replace(/\s+/g, ' ').trim();
      const sourceId = `kege:informatics:${task.taskId}`;

      if (!refresh && rawById.has(sourceId) && (!directToReady || readyById.has(sourceId))) {
        picked++;
        continue;
      }

      const { markdown, imageUrls } = htmlToBasicMarkdown(task.text ?? '');
      if (markdown.length < 15) continue;

      const imageFiles: string[] = [];
      for (let i = 0; i < imageUrls.length; i++) {
        const saved = await downloadKegeAsset(
          imageUrls[i],
          imagesDir,
          `${task.taskId}_img_${i + 1}.png`,
        );
        if (saved) imageFiles.push(saved);
      }

      const attachmentFiles: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const fallback = `${task.taskId}_file_${i + 1}${extname(f.name ?? f.url) || '.txt'}`;
        const saved = await downloadKegeAsset(f.url, filesDir, f.name ?? fallback);
        if (saved) attachmentFiles.push(saved);
      }

      const acceptedAnswers = buildAcceptedAnswers(normalizedKey);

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
      });

      if (directToReady) {
        readyById.set(sourceId, {
          sourceId,
          subjectSlug: 'informatics',
          categoryNumber: num,
          type: 'SHORT_ANSWER',
          content: markdown,
          imageFile: imageFiles[0] ?? null,
          attachmentFiles,
          acceptedAnswers,
          options: [],
          explanation: null,
          difficulty: mapKegeDifficulty(task.difficulty),
          verified: true, // Ответ взят напрямую из ключа КЕГЭ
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
      `Готовых к импорту (без Gemini): ${readyById.size} → data/exercises/informatics.json`,
    );
  }
}

main().catch((err) => {
  console.error('Ошибка парсера КЕГЭ:', err);
  process.exit(1);
});
