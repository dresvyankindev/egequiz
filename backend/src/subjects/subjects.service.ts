import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class SubjectsService {
    constructor(
        private readonly prisma: PrismaService
    ) {}

  async getSubjects() {
    const subjects = await this.prisma.client.orm.public.Subject.where((s) =>
      s.isActive.eq(true),
    )
      .where((s) => s.exercises.some((e) => e.isActive.eq(true)))
      .select('name', 'description', 'slug', 'id')
      .orderBy((s) => s.sortOrder.asc())
      .all();

    return subjects;
  }

  async getCategories(slug: string) {
    const subject = await this.prisma.client.orm.public.Subject.where((s) =>
      s.slug.eq(slug),
    )
      .where((s) => s.isActive.eq(true))
      .select('id')
      .first();

    if (!subject) throw new NotFoundException('Предмет не найден.');

    const categories = await this.prisma.client.orm.public.Category.where((c) =>
      c.subjectId.eq(subject.id),
    )
      .where((c) => c.exercises.some((e) => e.isActive.eq(true)))
      .select('id', 'description', 'maxPoints', 'name', 'number')
      .orderBy((c) => c.number.asc())
      .all();

    return categories;
  }
}
