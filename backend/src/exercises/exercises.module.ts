import { Module } from '@nestjs/common';
import { AdminReportsController } from './admin-reports.controller.js';
import { ExercisesController } from './exercises.controller.js';
import { ExercisesService } from './exercises.service.js';
import { ReportsService } from './reports.service.js';

@Module({
  controllers: [ExercisesController, AdminReportsController],
  providers: [ExercisesService, ReportsService],
  exports: [ExercisesService, ReportsService],
})
export class ExercisesModule {}
