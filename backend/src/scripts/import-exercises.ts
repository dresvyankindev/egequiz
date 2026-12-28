/*
 * Запуск (из backend/):
 *   npm run import:exercises -- --subject=math-prof
 *   npm run import:exercises -- --core
 *   npm run import:exercises -- --all
 *   npm run import:exercises -- --core --dry-run
 *   npm run import:exercises -- --subject=informatics --reupload-media
 */

import 'dotenv/config';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { CloudinaryService } from '../cloudinary/cloudinary.service.js';
import { db } from '../prisma/db.js';
import { CORE_SUBJECT_SLUGS, findSubjectInCatalog } from './catalog.js';
import {
  DATA_DIR,
  EXERCISES_DIR,
  ReadyExerciseSchema,
  type ReadyExercise,
  calculateTimeLimitSec,
  getExerciseImageFiles,
  parseCliArgs,
  readJsonFile,
  sanitizeMarkdownContent,
  validateMarkdownQuality,
} from './types.js';

function cleanAttachmentDisplayName(rawBaseName: string): string {
  return rawBaseName.replace(/^\d+__/, '') || rawBaseName;
}

async function importSubjectFile(
  slug: string,
  cloudinary: CloudinaryService | null,
  opts: {
    dryRun: boolean;
    includeUnverified: boolean;
    reuploadMedia: boolean;
    forceOverwrite: boolean;
  },
): Promise<void> {
  const filePath = resolve(EXERCISES_DIR, `${slug}.json`);
  if (!existsSync(filePath)) {
    console.warn(`⏭ Файл ${filePath} не найден, пропускаем.`);
    return;
  }

  const rawItems = readJsonFile<unknown[]>(filePath, []);
  const catalogSubject = findSubjectInCatalog(slug);

  const validItems: ReadyExercise[] = [];
  let mdWarnings = 0;

  for (let i = 0; i < rawItems.length; i++) {
    const parsed = ReadyExerciseSchema.safeParse(rawItems[i]);
    if (!parsed.success) {
      console.warn(
        `  ⚠ [${slug}] запись #${i} не прошла валидацию zod:`,
        parsed.error.issues
          .map((e) => `${e.path.join('.')}: ${e.message}`)
          .join('; '),
      );
      continue;
    }
    if (!opts.includeUnverified && !parsed.data.verified) {
      continue;
    }

    const cleanContent = sanitizeMarkdownContent(parsed.data.content);
    const issues = validateMarkdownQuality(cleanContent);
    if (issues.length > 0) {
      mdWarnings++;
      console.warn(
        `  ⚠ [${slug}] ${parsed.data.sourceId} проблемы в Markdown: ${issues.join('; ')}`,
      );
    }

    validItems.push({
      ...parsed.data,
      content: cleanContent,
      explanation: parsed.data.explanation
        ? sanitizeMarkdownContent(parsed.data.explanation)
        : null,
    });
  }

  console.log(
    `\n=== Импорт ${slug}: валидных заданий ${validItems.length} из ${rawItems.length}${mdWarnings > 0 ? ` (предупреждений Markdown: ${mdWarnings})` : ''} ===`,
  );
  if (validItems.length === 0) return;

  if (opts.dryRun) {
    let missingFiles = 0;
    for (const item of validItems) {
      for (const rel of getExerciseImageFiles(item)) {
        if (!existsSync(resolve(DATA_DIR, rel))) {
          missingFiles++;
          console.warn(`  ⚠ [dry-run] Нет картинки: ${rel} (${item.sourceId})`);
        }
      }
      for (const rel of item.attachmentFiles) {
        if (!existsSync(resolve(DATA_DIR, rel))) {
          missingFiles++;
          console.warn(`  ⚠ [dry-run] Нет вложения: ${rel} (${item.sourceId})`);
        }
      }
    }
    console.log(
      `  [dry-run] Проверка завершена (пропущенных медиафайлов: ${missingFiles}). Запись в БД и Cloudinary пропущена.`,
    );
    return;
  }

  const dbSubject = await db.orm.public.Subject.where({ slug })
    .select('id', 'name')
    .first();
  if (!dbSubject) {
    throw new Error(
      `Предмет "${slug}" не найден в БД. Сначала выполни: npm run seed:catalog`,
    );
  }

  const dbCategories = await db.orm.public.Category.where({
    subjectId: dbSubject.id,
  })
    .select('id', 'number')
    .all();

  const categoryIdByNumber = new Map<number, number>(
    dbCategories.map((c) => [c.number, c.id]),
  );

  let created = 0;
  let updated = 0;
  let skipped = 0;
  let skippedManual = 0;

  for (const item of validItems) {
    const categoryId = categoryIdByNumber.get(item.categoryNumber);
    if (!categoryId) {
      console.warn(
        `  ⚠ Пропуск ${item.sourceId}: номер КИМ №${item.categoryNumber} не найден в БД для ${slug}. Выполни npm run seed:catalog.`,
      );
      skipped++;
      continue;
    }

    const existing = await db.orm.public.Exercise.where({
      sourceId: item.sourceId,
    })
      .select(
        'id',
        'imageUrl',
        'imagePublicId',
        'imageUrls',
        'imagePublicIds',
        'manuallyEdited',
      )
      .first();

    if (existing?.manuallyEdited && !opts.forceOverwrite) {
      skippedManual++;
      continue;
    }

    const localImages = getExerciseImageFiles(item);
    const existingUrls =
      existing && existing.imageUrls.length > 0
        ? [...existing.imageUrls]
        : existing?.imageUrl
          ? [existing.imageUrl]
          : [];
    const existingPublicIds =
      existing && existing.imagePublicIds.length > 0
        ? [...existing.imagePublicIds]
        : existing?.imagePublicId
          ? [existing.imagePublicId]
          : [];

    let imageUrls = existingUrls;
    let imagePublicIds = existingPublicIds;

    const needImageUpload =
      Boolean(cloudinary) &&
      localImages.length > 0 &&
      (opts.reuploadMedia || existingUrls.length !== localImages.length);

    if (needImageUpload && cloudinary) {
      const nextUrls: string[] = [];
      const nextPublicIds: string[] = [];

      for (let idx = 0; idx < localImages.length; idx++) {
        const relImg = localImages[idx];
        const absImg = resolve(DATA_DIR, relImg);
        if (!existsSync(absImg)) {
          console.warn(`  ⚠ Картинка не найдена на диске: ${absImg}`);
          continue;
        }
        const buf = readFileSync(absImg);
        const key = idx === 0 ? item.sourceId : `${item.sourceId}_img_${idx + 1}`;
        const uploaded = await cloudinary.uploadExerciseImage(slug, key, buf);
        nextUrls.push(uploaded.url);
        nextPublicIds.push(uploaded.publicId);
      }

      if (nextUrls.length > 0) {
        imageUrls = nextUrls;
        imagePublicIds = nextPublicIds;
      }
    } else if (localImages.length === 0) {
      imageUrls = [];
      imagePublicIds = [];
    }

    const imageUrl = imageUrls[0] ?? null;
    const imagePublicId = imagePublicIds[0] ?? null;

    const catSeed = catalogSubject?.categories.find(
      (c) => c.number === item.categoryNumber,
    );
    const timeLimitSec = calculateTimeLimitSec({
      subjectSlug: slug,
      baseTimeSec: catSeed?.baseTimeSec ?? 60,
      difficulty: item.difficulty,
      content: item.content,
      hasImage: imageUrls.length > 0,
      hasAttachments: item.attachmentFiles.length > 0,
    });

    let exerciseId: number;
    if (existing) {
      await db.orm.public.Exercise.where({ id: existing.id }).update({
        categoryId,
        type: item.type,
        content: item.content,
        imageUrl,
        imagePublicId,
        imageUrls,
        imagePublicIds,
        acceptedAnswers: item.acceptedAnswers,
        explanation: item.explanation,
        difficulty: item.difficulty,
        timeLimitSec,
        isActive: true,
      });
      exerciseId = existing.id;
      updated++;
    } else {
      const inserted = await db.orm.public.Exercise.select('id').create({
        subjectId: dbSubject.id,
        categoryId,
        sourceId: item.sourceId,
        type: item.type,
        content: item.content,
        imageUrl,
        imagePublicId,
        imageUrls,
        imagePublicIds,
        acceptedAnswers: item.acceptedAnswers,
        explanation: item.explanation,
        difficulty: item.difficulty,
        timeLimitSec,
        isActive: true,
      });
      exerciseId = inserted.id;
      created++;
    }

    await db.orm.public.ExerciseOption.where({ exerciseId }).deleteAndCount();
    for (let idx = 0; idx < item.options.length; idx++) {
      await db.orm.public.ExerciseOption.create({
        exerciseId,
        text: item.options[idx].text,
        isCorrect: item.options[idx].isCorrect,
        sortOrder: idx,
      });
    }

    if (item.attachmentFiles.length > 0 && cloudinary) {
      for (const relFile of item.attachmentFiles) {
        const absFile = resolve(DATA_DIR, relFile);
        if (!existsSync(absFile)) {
          console.warn(`  ⚠ Файл-вложение не найден на диске: ${absFile}`);
          continue;
        }
        const displayFileName = cleanAttachmentDisplayName(basename(absFile));

        const existingAtt = await db.orm.public.ExerciseAttachment.where({
          exerciseId,
          fileName: displayFileName,
        })
          .select('id')
          .first();

        if (existingAtt && !opts.reuploadMedia) {
          continue;
        }

        const buf = readFileSync(absFile);
        const stored = await cloudinary.uploadExerciseAttachment(
          slug,
          item.sourceId,
          displayFileName,
          buf,
        );

        if (existingAtt) {
          await db.orm.public.ExerciseAttachment.where({
            id: existingAtt.id,
          }).update({
            url: stored.url,
            publicId: stored.publicId,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
          });
        } else {
          await db.orm.public.ExerciseAttachment.create({
            exerciseId,
            fileName: stored.fileName,
            url: stored.url,
            publicId: stored.publicId,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
          });
        }
      }
    }
  }

  console.log(
    `  ✓ ${slug}: создано ${created}, обновлено ${updated}, пропущено ${skipped}${skippedManual > 0 ? ` (сохранено ручных правок: ${skippedManual})` : ''}`,
  );
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const subjectSlug = typeof args.subject === 'string' ? args.subject : null;
  const runAll = args.all === true;
  const runCore = args.core === true;
  const dryRun = args['dry-run'] === true;
  const includeUnverified = args['include-unverified'] === true;
  const reuploadMedia = args['reupload-media'] === true;
  const forceOverwrite = args['force-overwrite'] === true;

  if (!subjectSlug && !runAll && !runCore) {
    console.log('Укажи предмет, --core или --all! Примеры:');
    console.log('  npm run import:exercises -- --core');
    console.log('  npm run import:exercises -- --subject=math-prof');
    console.log('  npm run import:exercises -- --all --dry-run');
    process.exit(1);
  }

  let slugs: string[] = [];
  if (runAll) {
    if (existsSync(EXERCISES_DIR)) {
      slugs = readdirSync(EXERCISES_DIR)
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.replace(/\.json$/, ''));
    }
  } else if (runCore) {
    slugs = [...CORE_SUBJECT_SLUGS];
  } else {
    slugs = [subjectSlug!];
  }

  if (slugs.length === 0) {
    console.log(`В папке ${EXERCISES_DIR} пока нет JSON-файлов для импорта.`);
    return;
  }

  const cloudinary = dryRun ? null : new CloudinaryService();
  if (!dryRun) {
    await db.connect();
  }

  try {
    for (const slug of slugs) {
      await importSubjectFile(slug, cloudinary, {
        dryRun,
        includeUnverified,
        reuploadMedia,
        forceOverwrite,
      });
    }
  } finally {
    if (!dryRun) {
      await db.close();
    }
  }

  console.log('\nИмпорт завершён.');
}

main().catch((err) => {
  console.error('Ошибка импорта заданий:', err);
  process.exit(1);
});
