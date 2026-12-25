import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { BrowserOriginGuard } from '../auth/browser-origin.guard.js';
import { RequireRoles } from '../auth/roles.guard.js';
import type { AuthenticatedRequest } from '../auth/session.guard.js';
import { ResolveReportDto } from './dto/report.dto.js';
import { ReportsService } from './reports.service.js';
import { REPORT_STATUSES, type ReportStatusType } from './types.js';

function parseOptionalPositiveInt(
  raw: string | undefined,
  fieldName: string,
): number | undefined {
  if (raw === undefined || raw === '') return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new BadRequestException(
      `Параметр ${fieldName} должен быть положительным целым числом.`,
    );
  }
  return parsed;
}

function parseOptionalStatus(
  raw: string | undefined,
): ReportStatusType | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (!(REPORT_STATUSES as readonly string[]).includes(raw)) {
    throw new BadRequestException(
      `Некорректный статус. Допустимые значения: ${REPORT_STATUSES.join(', ')}.`,
    );
  }
  return raw as ReportStatusType;
}

@Controller('admin/reports')
@RequireRoles('ADMIN', 'MODERATOR')
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  listReports(
    @Query('status') rawStatus?: string,
    @Query('subjectId') rawSubjectId?: string,
    @Query('exerciseId') rawExerciseId?: string,
    @Query('grouped') grouped?: string,
  ) {
    const status = parseOptionalStatus(rawStatus);
    const subjectId = parseOptionalPositiveInt(rawSubjectId, 'subjectId');
    const exerciseId = parseOptionalPositiveInt(rawExerciseId, 'exerciseId');

    if (grouped === 'true') {
      return this.reports.getGroupedReports({ status, subjectId });
    }

    return this.reports.getReports({ status, subjectId, exerciseId });
  }

  @Get('stats')
  getStats() {
    return this.reports.getOpenReportsCount();
  }

  @Get(':id')
  getReport(@Param('id', ParseIntPipe) id: number) {
    return this.reports.getReportById(id);
  }

  @Patch(':id')
  @UseGuards(BrowserOriginGuard)
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolveReportDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reports.updateReportStatus(id, request.authUser.id, dto.status);
  }

  @Post('exercise/:exerciseId/resolve')
  @HttpCode(HttpStatus.OK)
  @UseGuards(BrowserOriginGuard)
  resolveForExercise(
    @Param('exerciseId', ParseIntPipe) exerciseId: number,
    @Body() dto: ResolveReportDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reports.resolveExerciseReports(
      exerciseId,
      request.authUser.id,
      dto.status,
    );
  }
}
