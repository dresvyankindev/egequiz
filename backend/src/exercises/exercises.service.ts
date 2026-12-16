import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ExercisesService {
  constructor(private readonly prisma: PrismaService) {}

  async getExerciseById(id: number) {
    const exercise = await this.prisma.client.orm.public.Exercise.where((e) =>
      e.id.eq(id),
    ).first();

    if (!exercise) {
      throw new NotFoundException('Задание не найдено.');
    }

    return exercise;
  }

  async assertExerciseExists(id: number): Promise<void> {
    const exercise = await this.prisma.client.orm.public.Exercise.where((e) =>
      e.id.eq(id),
    )
      .select('id')
      .first();

    if (!exercise) {
      throw new NotFoundException('Задание не найдено.');
    }
  }
}
