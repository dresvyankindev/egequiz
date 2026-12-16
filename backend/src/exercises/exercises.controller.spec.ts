import { vi } from 'vitest';
import type { AuthenticatedRequest } from '../auth/session.guard.js';
import { ExercisesController } from './exercises.controller.js';
import type { ReportsService } from './reports.service.js';

describe('ExercisesController', () => {
  it('delegates report creation with authenticated user id', async () => {
    const reports = {
      createReport: vi.fn().mockResolvedValue({ id: 1, status: 'OPEN' }),
    } as unknown as ReportsService;

    const controller = new ExercisesController(reports);
    const dto = {
      exerciseId: 12,
      reason: 'WRONG_ANSWER' as const,
      description: 'Неверный ответ',
    };
    const req = { authUser: { id: 5 } } as AuthenticatedRequest;

    const result = await controller.report(dto, req);

    expect(reports.createReport).toHaveBeenCalledWith(5, dto);
    expect(result).toEqual({ id: 1, status: 'OPEN' });
  });
});
