/*
 * Запуск (из backend/):
 *   npm run import:exercises -- --subject=math-prof
 *   npm run import:exercises -- --all
 *   npm run import:exercises -- --subject=informatics --dry-run
 */

import 'dotenv/config';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { CloudinaryService } from '../cloudinary/cloudinary.service.js';
import { db } from '../prisma/db.js';
import { findSubjectInCatalog } from './catalog.js';
import {
  DATA_DIR,
  EXERCISES_DIR,
  ReadyExerciseSchema,
  type ReadyExercise,
  calculateTimeLimitSec,
  parseCliArgs,
  readJsonFile,
} from './types.js';

async function importSubjectFile(
  slug: string,
  cloudinary: CloudinaryService | null,
  opts: { dryRun: boolean; includeUnverified: boolean },
): Promise<void> {
  const filePath = resolve(EXERCISES_DIR, `${slug}.json`);
  if (!existsSync(filePath)) {
    console.warn(`⏭ Файл ${filePath} не найден, пропускаем.`);
    return;
  }

  const rawItems = readJsonFile<unknown[]>(filePath, []);
  const catalogSubject = findSubjectInCatalog(slug);

  const validItems: ReadyExercise[] = [];
  for (let i = 0; i < rawItems.length; i++) {
    const parsed = ReadyExerciseSchema.safeParse(rawItems[i]);
    if (!parsed.success) {
      console.warn(
        `  ⚠ [${slug}] запись #${i} не прошла валидацию zod:`,
        parsed.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
      );
      continue;
    }
    if (!opts.includeUnverified && !parsed.data.verified) {
      continue;
    }
    validItems.push(parsed.data);
  }

  console.log(
    `\n=== Импорт ${slug}: валидных заданий ${validItems.length} из ${rawItems.length} ===`,
  );
  if (validItems.length === 0) return;

  if (opts.dryRun) {
    console.log('  [dry-run] Валидация прошла успешно, запись в БД и Cloudinary пропущена.');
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

  for (const item of validItems) {
    const categoryId = categoryIdByNumber.get(item.categoryNumber);
    if (!categoryId) {
      console.warn(
        `  ⚠ Пропуск ${item.sourceId}: номер КИМ №${item.categoryNumber} не найден в БД для ${slug}.`,
      );
      skipped++;
      continue;
    }

    const existing = await db.orm.public.Exercise.where({
      sourceId: item.sourceId,
    })
      .select('id', 'imageUrl', 'imagePublicId')
      .first();

    let imageUrl = existing?.imageUrl ?? null;
    let imagePublicId = existing?.imagePublicId ?? null;

    if (item.imageFile && cloudinary) {
      const absImg = resolve(DATA_DIR, item.imageFile);
      if (existsSync(absImg)) {
        const buf = readFileSync(absImg);
        const uploaded = await cloudinary.uploadExerciseImage(
          slug,
          item.sourceId,
          buf,
        );
        imageUrl = uploaded.url;
        imagePublicId = uploaded.publicId;
      } else {
        console.warn(`  ⚠ Картинка не найдена на диске: ${absImg}`);
      }
    }

    const catSeed = catalogSubject?.categories.find(
      (c) => c.number === item.categoryNumber,
    );
    const timeLimitSec = calculateTimeLimitSec({
      subjectSlug: slug,
      baseTimeSec: catSeed?.baseTimeSec ?? 60,
      difficulty: item.difficulty,
      content: item.content,
      hasImage: Boolean(imageUrl),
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
        acceptedAnswers: item.acceptedAnswers,
        explanation: item.explanation,
        difficulty: item.difficulty,
        timeLimitSec,
        isActive: true,
      });
      exerciseId = inserted.id;
      created++;
    }

    if (item.options.length > 0) {
      await db.orm.public.ExerciseOption.where({ exerciseId }).delete();
      for (let idx = 0; idx < item.options.length; idx++) {
        await db.orm.public.ExerciseOption.create({
          exerciseId,
          text: item.options[idx].text,
          isCorrect: item.options[idx].isCorrect,
          sortOrder: idx,
        });
      }
    }

    if (item.attachmentFiles.length > 0 && cloudinary) {
      for (const relFile of item.attachmentFiles) {
        const absFile = resolve(DATA_DIR, relFile);
        if (!existsSync(absFile)) {
          console.warn(`  ⚠ Файл-вложение не найден на диске: ${absFile}`);
          continue;
        }
        const fileName = basename(absFile);
        const buf = readFileSync(absFile);
        const stored = await cloudinary.uploadExerciseAttachment(
          slug,
          item.sourceId,
          fileName,
          buf,
        );

        const existingAtt = await db.orm.public.ExerciseAttachment.where({
          exerciseId,
          fileName: stored.fileName,
        })
          .select('id')
          .first();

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
    `  ✓ ${slug}: создано ${created}, обновлено ${updated}, пропущено ${skipped}`,
  );
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const subjectSlug = typeof args.subject === 'string' ? args.subject : null;
  const runAll = args.all === true;
  const dryRun = args['dry-run'] === true;
  const includeUnverified = args['include-unverified'] === true;

  if (!subjectSlug && !runAll) {
    console.log('Укажи предмет или --all! Примеры:');
    console.log('  npm run import:exercises -- --subject=math-prof');
    console.log('  npm run import:exercises -- --all');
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
      await importSubjectFile(slug, cloudinary, { dryRun, includeUnverified });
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
