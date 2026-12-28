import { apiUrl } from './constants';
import type { GamePhase } from './socket';
import type { UserRole } from './users';

const baseUrl = apiUrl.replace(/\/$/, '');

export interface GameRef {
  id: number;
  code: string;
}

export interface AuthMeUser {
  id: number;
  username: string;
  firstName: string | null;
  lastName: string | null;
  grade: number | null;
  role: UserRole;
  provider: 'CREDENTIALS' | 'TELEGRAM' | 'GOOGLE';
}

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string; activeCode?: string };

async function parseError(response: Response): Promise<{
  message: string;
  activeCode?: string;
}> {
  if (response.status === 429) {
    return { message: 'Слишком много попыток. Попробуйте позже.' };
  }
  if (response.status >= 500) {
    return { message: 'Сервис временно недоступен. Попробуйте позже.' };
  }

  const body = (await response.json().catch(() => null)) as {
    message?: unknown;
    code?: unknown;
  } | null;

  const activeCode = typeof body?.code === 'string' ? body.code : undefined;

  if (typeof body?.message === 'string') {
    return { message: body.message, activeCode };
  }
  if (Array.isArray(body?.message)) {
    const messages = body.message.filter(
      (item): item is string => typeof item === 'string',
    );
    if (messages.length > 0) {
      return { message: messages.join(' '), activeCode };
    }
  }

  return { message: 'Не удалось выполнить запрос.', activeCode };
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      credentials: 'include',
      ...init,
    });

    if (!response.ok) {
      const { message, activeCode } = await parseError(response);
      return { ok: false, status: response.status, message, activeCode };
    }

    const text = await response.text();
    const data = (text ? JSON.parse(text) : null) as T;
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'Нет соединения с сервером.',
    };
  }
}

const activeGameListeners = new Set<() => void>();

export function subscribeActiveGameChange(listener: () => void) {
  activeGameListeners.add(listener);
  return () => {
    activeGameListeners.delete(listener);
  };
}

export function notifyActiveGameChanged() {
  for (const listener of activeGameListeners) {
    listener();
  }
}

export async function createGame(maxPlayers: number, questionsCount: number) {
  const res = await requestJson<GameRef>('/games', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ maxPlayers, questionsCount }),
  });
  if (res.ok) notifyActiveGameChanged();
  return res;
}

export async function joinGame(code: string) {
  const res = await requestJson<GameRef>('/games/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code.trim().toUpperCase() }),
  });
  if (res.ok) notifyActiveGameChanged();
  return res;
}

export function getActiveGame() {
  return requestJson<{ id: number; code: string } | null>('/games/active');
}

export async function leaveGameRequest() {
  const res = await requestJson<{
    code: string;
    cancelled: boolean;
    newHostId: number | null;
  }>('/games/leave', {
    method: 'POST',
  });
  if (res.ok) notifyActiveGameChanged();
  return res;
}

export function getCurrentAuthUser() {
  return requestJson<AuthMeUser>('/auth/me');
}

type LeaveHandler = () => Promise<void>;
let activeLeaveHandler: LeaveHandler | null = null;
let activeLeaveRequiresConfirm = true;

export function registerActiveLeaveHandler(
  handler: LeaveHandler,
  options?: { requireConfirm?: boolean },
) {
  activeLeaveHandler = handler;
  activeLeaveRequiresConfirm = options?.requireConfirm ?? true;
  return () => {
    if (activeLeaveHandler === handler) {
      activeLeaveHandler = null;
      activeLeaveRequiresConfirm = true;
    }
  };
}

export function shouldConfirmActiveLeave(): boolean {
  return activeLeaveHandler !== null && activeLeaveRequiresConfirm;
}

export async function leaveActiveGame(): Promise<{ redirected: boolean }> {
  if (activeLeaveHandler) {
    await activeLeaveHandler();
    return { redirected: true };
  }
  await leaveGameRequest().catch(() => null);
  return { redirected: false };
}

let currentGamePhase: GamePhase | null = null;
const phaseListeners = new Set<() => void>();

export function setCurrentGamePhase(phase: GamePhase | null) {
  if (currentGamePhase === phase) return;
  currentGamePhase = phase;
  for (const listener of phaseListeners) {
    listener();
  }
}

export function subscribeGamePhase(listener: () => void) {
  phaseListeners.add(listener);
  return () => {
    phaseListeners.delete(listener);
  };
}

export function getCurrentGamePhase(): GamePhase | null {
  return currentGamePhase;
}
