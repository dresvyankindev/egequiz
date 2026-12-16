/*
 * Запуск (из backend/):
 *   npm run seed:catalog
 */

import 'dotenv/config';
import { db } from '../prisma/db.js';
import { EGE_CATALOG } from './catalog.js';

async function main() {
  console.log('Подключаемся к PostgreSQL...');
  await db.connect();

  try {
    let subjectsCreated = 0;
    let subjectsUpdated = 0;
    let categoriesCreated = 0;
    let categoriesUpdated = 0;

    for (const subj of EGE_CATALOG) {
      const existingSubject = await db.orm.public.Subject.where({
        slug: subj.slug,
      })
        .select('id')
        .first();

      let subjectId: number;

      if (existingSubject) {
        await db.orm.public.Subject.where({ id: existingSubject.id }).update({
          name: subj.name,
          description: subj.description,
          sortOrder: subj.sortOrder,
          isActive: true,
        });
        subjectId = existingSubject.id;
        subjectsUpdated++;
      } else {
        const created = await db.orm.public.Subject.select('id').create({
          slug: subj.slug,
          name: subj.name,
          description: subj.description,
          sortOrder: subj.sortOrder,
          isActive: true,
        });
        subjectId = created.id;
        subjectsCreated++;
      }

      for (const cat of subj.categories) {
        const existingCat = await db.orm.public.Category.where({
          subjectId,
          number: cat.number,
        })
          .select('id')
          .first();

        if (existingCat) {
          await db.orm.public.Category.where({ id: existingCat.id }).update({
            name: cat.name,
            maxPoints: cat.maxPoints,
          });
          categoriesUpdated++;
        } else {
          await db.orm.public.Category.create({
            subjectId,
            number: cat.number,
            name: cat.name,
            maxPoints: cat.maxPoints,
          });
          categoriesCreated++;
        }
      }

      console.log(
        `  ✓ ${subj.name} (${subj.slug}): ${subj.categories.length} номеров КИМ`,
      );
    }

    console.log('\nГотово!');
    console.log(
      `Предметы: создано ${subjectsCreated}, обновлено ${subjectsUpdated}`,
    );
    console.log(
      `Категории КИМ: создано ${categoriesCreated}, обновлено ${categoriesUpdated}`,
    );
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('Ошибка при заполнении справочника:', err);
  process.exit(1);
});
