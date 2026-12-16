import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import {
  REPORT_REASONS,
  REPORT_RESOLVE_STATUSES,
  type ReasonType,
  type ReportResolveStatusType,
} from '../types.js';

export class CreateReportDto {
  @IsInt({ message: 'ID задания должно быть числом.' })
  @Min(1, { message: 'Некорректный ID задания.' })
  exerciseId: number;

  @IsString({ message: 'Причина жалобы должна быть строкой.' })
  @IsIn(REPORT_REASONS, { message: 'Некорректная причина жалобы.' })
  reason: ReasonType;

  @IsOptional()
  @IsString({ message: 'Описание должно быть строкой.' })
  @MaxLength(500, { message: 'Описание слишком длинное (макс. 500 символов).' })
  description?: string;

  @IsOptional()
  @IsString({ message: 'Ответ игрока должен быть строкой.' })
  @MaxLength(200, { message: 'Ответ слишком длинный (макс. 200 символов).' })
  userAnswer?: string;
}

export class ResolveReportDto {
  @IsString({ message: 'Статус должен быть строкой.' })
  @IsIn(REPORT_RESOLVE_STATUSES, {
    message: 'Статус должен быть RESOLVED или DISMISSED.',
  })
  status: ReportResolveStatusType;
}
