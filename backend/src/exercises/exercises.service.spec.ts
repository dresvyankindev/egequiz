import { NotFoundException } from '@nestjs/common';
import { vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ExercisesService } from './exercises.service.js';

describe('ExercisesService', () => {
  it('throws NotFoundException when exercise does not exist', async () => {
    const chain = {
      where: vi.fn(),
      select: vi.fn(),
      first: vi.fn().mockResolvedValue(null),
    };
    chain.where.mockReturnValue(chain);
    chain.select.mockReturnValue(chain);

    const prisma = {
      client: { orm: { public: { Exercise: chain } } },
    } as unknown as PrismaService;

    const service = new ExercisesService(prisma);

    await expect(service.getExerciseById(123)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.assertExerciseExists(123)).rejects.toThrow(
      NotFoundException,
    );
  });
});
