import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateReportDto } from './dto/report.dto.js';
import { ExercisesService } from './exercises.service.js';
import type { ReportResolveStatusType, ReportStatusType } from './types.js';

export interface GetReportsFilters {
  status?: ReportStatusType;
  subjectId?: number;
  exerciseId?: number;
}

const REPORT_COOLDOWN_MS = 3_000;
const REPORT_WINDOW_MS = 5 * 60_000;
const MAX_REPORTS_PER_WINDOW = 10;

@Injectable()
export class ReportsService {
  private readonly userReportTimestamps = new Map<number, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly exercises: ExercisesService,
  ) {}

  private assertWithinRateLimit(reporterId: number, now = Date.now()): void {
    const recent = (this.userReportTimestamps.get(reporterId) ?? []).filter(
      (ts) => now - ts < REPORT_WINDOW_MS,
    );

    const last = recent.at(-1);
    if (last !== undefined && now - last < REPORT_COOLDOWN_MS) {
      throw new HttpException(
        'Слишком частая отправка жалоб. Подождите пару секунд.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (recent.length >= MAX_REPORTS_PER_WINDOW) {
      throw new HttpException(
        'Достигнут лимит жалоб за 5 минут. Попробуйте чуть позже.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (recent.length > 0) {
      this.userReportTimestamps.set(reporterId, recent);
    } else {
      this.userReportTimestamps.delete(reporterId);
    }
  }

  private recordReportTimestamp(reporterId: number, now = Date.now()): void {
    const recent = (this.userReportTimestamps.get(reporterId) ?? []).filter(
      (ts) => now - ts < REPORT_WINDOW_MS,
    );
    recent.push(now);
    this.userReportTimestamps.set(reporterId, recent);
  }

  async createReport(reporterId: number, dto: CreateReportDto) {
    this.assertWithinRateLimit(reporterId);
    await this.exercises.assertExerciseExists(dto.exerciseId);

    const existingOpen = await this.prisma.client.orm.public.ExerciseReport
      .where((r) => r.exerciseId.eq(dto.exerciseId))
      .where((r) => r.reporterId.eq(reporterId))
      .where((r) => r.status.eq('OPEN'))
      .select('id')
      .first();

    if (existingOpen) {
      throw new ConflictException('Вы уже отправили жалобу на это задание.');
    }

    const description = dto.description?.trim() || null;
    const userAnswer = dto.userAnswer?.trim() || null;

    const report = await this.prisma.client.orm.public.ExerciseReport.create({
      reporterId,
      exerciseId: dto.exerciseId,
      reason: dto.reason,
      description,
      userAnswer,
      status: 'OPEN',
    });

    this.recordReportTimestamp(reporterId);
    return report;
  }

  private buildDetailedReportsQuery() {
    return this.prisma.client.orm.public.ExerciseReport.include(
      'reporter',
      (u) => u.select('id', 'username', 'firstName', 'lastName'),
    )
      .include('resolvedBy', (u) =>
        u.select('id', 'username', 'firstName', 'lastName'),
      )
      .include('exercise', (e) =>
        e
          .select(
            'id',
            'sourceId',
            'subjectId',
            'categoryId',
            'type',
            'content',
            'imageUrl',
            'imageUrls',
            'acceptedAnswers',
            'explanation',
            'difficulty',
            'timeLimitSec',
            'isActive',
            'manuallyEdited',
          )
          .include('subject', (s) => s.select('id', 'slug', 'name'))
          .include('category', (c) => c.select('id', 'number', 'name')),
      );
  }

  async getReports(filters: GetReportsFilters = {}) {
    let query = this.buildDetailedReportsQuery();

    if (filters.status) {
      const status = filters.status;
      query = query.where((r) => r.status.eq(status));
    }

    if (filters.exerciseId !== undefined) {
      const exerciseId = filters.exerciseId;
      query = query.where((r) => r.exerciseId.eq(exerciseId));
    }

    const reports = await query.orderBy((r) => r.createdAt.desc()).all();

    if (filters.subjectId !== undefined) {
      return reports.filter((r) => r.exercise?.subjectId === filters.subjectId);
    }

    return reports;
  }

  async getGroupedReports(
    filters: Pick<GetReportsFilters, 'status' | 'subjectId'> = {},
  ) {
    const reports = await this.getReports(filters);

    type DetailedReport = (typeof reports)[number];
    type GroupedEntry = {
      exercise: DetailedReport['exercise'];
      reportsCount: number;
      openCount: number;
      latestReportAt: Date;
      reports: Array<Omit<DetailedReport, 'exercise'>>;
    };

    const byExercise = new Map<number, GroupedEntry>();

    for (const report of reports) {
      const { exercise, ...reportItem } = report;
      const existing = byExercise.get(report.exerciseId);

      if (!existing) {
        byExercise.set(report.exerciseId, {
          exercise,
          reportsCount: 1,
          openCount: report.status === 'OPEN' ? 1 : 0,
          latestReportAt: report.createdAt,
          reports: [reportItem],
        });
      } else {
        existing.reportsCount += 1;
        if (report.status === 'OPEN') existing.openCount += 1;
        if (report.createdAt > existing.latestReportAt) {
          existing.latestReportAt = report.createdAt;
        }
        existing.reports.push(reportItem);
      }
    }

    return [...byExercise.values()].sort((a, b) => {
      if (b.openCount !== a.openCount) return b.openCount - a.openCount;
      if (b.reportsCount !== a.reportsCount) {
        return b.reportsCount - a.reportsCount;
      }
      return b.latestReportAt.getTime() - a.latestReportAt.getTime();
    });
  }

  async getReportById(id: number) {
    const report = await this.buildDetailedReportsQuery()
      .where((r) => r.id.eq(id))
      .first();

    if (!report) {
      throw new NotFoundException('Жалоба не найдена.');
    }

    return report;
  }

  async updateReportStatus(
    id: number,
    resolvedById: number,
    status: ReportResolveStatusType,
  ) {
    const existing = await this.prisma.client.orm.public.ExerciseReport.where(
      (r) => r.id.eq(id),
    )
      .select('id')
      .first();

    if (!existing) {
      throw new NotFoundException('Жалоба не найдена.');
    }

    await this.prisma.client.orm.public.ExerciseReport.where((r) =>
      r.id.eq(id),
    ).update({
      status,
      resolvedById,
      resolvedAt: new Date(),
    });

    return this.getReportById(id);
  }

  async resolveExerciseReports(
    exerciseId: number,
    resolvedById: number,
    status: ReportResolveStatusType = 'RESOLVED',
  ) {
    await this.exercises.assertExerciseExists(exerciseId);

    const openReports = await this.prisma.client.orm.public.ExerciseReport
      .where((r) => r.exerciseId.eq(exerciseId))
      .where((r) => r.status.eq('OPEN'))
      .select('id')
      .all();

    if (openReports.length === 0) {
      return { exerciseId, status, updatedCount: 0 };
    }

    await this.prisma.client.orm.public.ExerciseReport.where((r) =>
      r.exerciseId.eq(exerciseId),
    )
      .where((r) => r.status.eq('OPEN'))
      .update({
        status,
        resolvedById,
        resolvedAt: new Date(),
      });

    return {
      exerciseId,
      status,
      updatedCount: openReports.length,
    };
  }

  async getOpenReportsCount() {
    const res = await this.prisma.client.orm.public.ExerciseReport.where((r) =>
      r.status.eq('OPEN'),
    ).aggregate((a) => ({
      count: a.count(),
    }));

    return { openCount: Number(res.count) };
  }
}
