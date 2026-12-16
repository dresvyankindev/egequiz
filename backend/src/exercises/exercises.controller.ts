import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { BrowserOriginGuard } from '../auth/browser-origin.guard.js';
import {
  type AuthenticatedRequest,
  SessionGuard,
} from '../auth/session.guard.js';
import { CreateReportDto } from './dto/report.dto.js';
import { ReportsService } from './reports.service.js';

@Controller('exercises')
export class ExercisesController {
  constructor(private readonly reports: ReportsService) {}

  @Post('report')
  @UseGuards(BrowserOriginGuard, SessionGuard)
  report(
    @Body() dto: CreateReportDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reports.createReport(request.authUser.id, dto);
  }
}
