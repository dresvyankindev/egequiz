import { apiUrl } from './constants';

const baseUrl = apiUrl.replace(/\/$/, '');

export type ReportReason =
  | 'WRONG_ANSWER'
  | 'BROKEN_FORMAT'
  | 'MISSING_MEDIA'
  | 'BAD_EXPLANATION'
  | 'OTHER';

export interface CreateReportInput {
  exerciseId: number;
  reason: ReportReason;
  description?: string;
  userAnswer?: string;
}

export type CreateReportResult =
  | { ok: true }
  | {
      ok: false;
      status: number;
      message: string;
      alreadyReported?: boolean;
    };

async function readErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | string[] };
    if (Array.isArray(body?.message) && body.message.length > 0) {
      return String(body.message[0]);
    }
    if (typeof body?.message === 'string' && body.message.trim()) {
      return body.message;
    }
  } catch {
  }
  return fallback;
}

export async function submitExerciseReport(
  input: CreateReportInput,
): Promise<CreateReportResult> {
  const description = input.description?.trim();
  const userAnswer = input.userAnswer?.trim();

  const body: CreateReportInput = {
    exerciseId: input.exerciseId,
    reason: input.reason,
    ...(description ? { description: description.slice(0, 500) } : {}),
    ...(userAnswer ? { userAnswer: userAnswer.slice(0, 200) } : {}),
  };

  try {
    const response = await fetch(`${baseUrl}/exercises/report`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (response.ok) {
      return { ok: true };
    }

    const message = await readErrorMessage(
      response,
      'Не удалось отправить жалобу. Попробуйте ещё раз.',
    );

    return {
      ok: false,
      status: response.status,
      message,
      alreadyReported: response.status === 409,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'Не удалось связаться с сервером.',
    };
  }
}
