import {
  ConflictException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { ExercisesService } from './exercises.service.js';
import { ReportsService } from './reports.service.js';

function createChainMock(terminal: Record<string, unknown>) {
  const chain: Record<string, unknown> = { ...terminal };
  for (const method of ['where', 'select', 'include', 'orderBy']) {
    chain[method] = vi.fn().mockReturnValue(chain);
  }
  return chain;
}

describe('ReportsService', () => {
  let service: ReportsService;
  let exercises: { assertExerciseExists: ReturnType<typeof vi.fn> };
  let reportTable: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T18:00:00.000Z'));

    exercises = {
      assertExerciseExists: vi.fn().mockResolvedValue(undefined),
    };

    reportTable = {
      where: vi.fn(),
      select: vi.fn(),
      include: vi.fn(),
      orderBy: vi.fn(),
      create: vi.fn(),
      first: vi.fn(),
      all: vi.fn(),
      update: vi.fn(),
      aggregate: vi.fn(),
    };

    for (const method of ['where', 'select', 'include', 'orderBy']) {
      reportTable[method].mockReturnValue(reportTable);
    }

    const prisma = {
      client: {
        orm: {
          public: {
            ExerciseReport: reportTable,
          },
        },
      },
    } as unknown as PrismaService;

    service = new ReportsService(
      prisma,
      exercises as unknown as ExercisesService,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates a report with trimmed description and userAnswer', async () => {
    reportTable.first.mockResolvedValueOnce(null);
    reportTable.create.mockResolvedValueOnce({
      id: 10,
      reporterId: 7,
      exerciseId: 42,
      reason: 'WRONG_ANSWER',
      description: 'Ответ 26, а не 25',
      userAnswer: '26',
      status: 'OPEN',
    });

    const created = await service.createReport(7, {
      exerciseId: 42,
      reason: 'WRONG_ANSWER',
      description: '  Ответ 26, а не 25  ',
      userAnswer: ' 26 ',
    });

    expect(exercises.assertExerciseExists).toHaveBeenCalledWith(42);
    expect(reportTable.create).toHaveBeenCalledWith({
      reporterId: 7,
      exerciseId: 42,
      reason: 'WRONG_ANSWER',
      description: 'Ответ 26, а не 25',
      userAnswer: '26',
      status: 'OPEN',
    });
    expect(created.id).toBe(10);
  });

  it('throws ConflictException when user already has an OPEN report on the exercise', async () => {
    reportTable.first.mockResolvedValueOnce({ id: 99 });

    await expect(
      service.createReport(7, {
        exerciseId: 42,
        reason: 'BROKEN_FORMAT',
      }),
    ).rejects.toThrow(ConflictException);

    expect(reportTable.create).not.toHaveBeenCalled();
  });

  it('enforces cooldown between consecutive reports from the same user', async () => {
    reportTable.first.mockResolvedValue(null);
    reportTable.create.mockResolvedValue({ id: 1 });

    await service.createReport(7, {
      exerciseId: 1,
      reason: 'MISSING_MEDIA',
    });

    await expect(
      service.createReport(7, {
        exerciseId: 2,
        reason: 'MISSING_MEDIA',
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof HttpException &&
        err.getStatus() === HttpStatus.TOO_MANY_REQUESTS,
    );

    vi.advanceTimersByTime(3_500);

    await expect(
      service.createReport(7, {
        exerciseId: 2,
        reason: 'MISSING_MEDIA',
      }),
    ).resolves.toEqual({ id: 1 });
  });

  it('groups reports by exercise sorted by openCount desc then latestReportAt desc', async () => {
    const ex1 = { id: 1, subjectId: 2, content: 'Q1' };
    const ex2 = { id: 2, subjectId: 2, content: 'Q2' };

    reportTable.all.mockResolvedValueOnce([
      {
        id: 1,
        exerciseId: 1,
        status: 'OPEN',
        createdAt: new Date('2026-12-14T17:00:00Z'),
        exercise: ex1,
      },
      {
        id: 2,
        exerciseId: 2,
        status: 'OPEN',
        createdAt: new Date('2026-12-14T17:10:00Z'),
        exercise: ex2,
      },
      {
        id: 3,
        exerciseId: 2,
        status: 'OPEN',
        createdAt: new Date('2026-12-14T17:20:00Z'),
        exercise: ex2,
      },
    ]);

    const grouped = await service.getGroupedReports({ status: 'OPEN' });

    expect(grouped).toHaveLength(2);
    expect(grouped[0].exercise?.id).toBe(2);
    expect(grouped[0].openCount).toBe(2);
    expect(grouped[0].reportsCount).toBe(2);
    expect(grouped[1].exercise?.id).toBe(1);
    expect(grouped[1].openCount).toBe(1);
  });

  it('throws NotFoundException when updating a missing report', async () => {
    reportTable.first.mockResolvedValueOnce(null);

    await expect(
      service.updateReportStatus(999, 1, 'RESOLVED'),
    ).rejects.toThrow(NotFoundException);
  });

  it('resolves all open reports for an exercise', async () => {
    const queryChain = createChainMock({
      all: vi.fn().mockResolvedValue([{ id: 1 }, { id: 2 }]),
      update: vi.fn().mockResolvedValue(undefined),
    });
    reportTable.where.mockReturnValue(queryChain);

    const result = await service.resolveExerciseReports(42, 1, 'RESOLVED');

    expect(exercises.assertExerciseExists).toHaveBeenCalledWith(42);
    expect(result).toEqual({
      exerciseId: 42,
      status: 'RESOLVED',
      updatedCount: 2,
    });
  });

  it('returns open reports count from aggregate', async () => {
    reportTable.aggregate.mockResolvedValueOnce({ count: 5 });

    await expect(service.getOpenReportsCount()).resolves.toEqual({
      openCount: 5,
    });
  });
});
