'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTransitionRouter } from 'next-transition-router';
import { Button } from '@heroui/react';
import {
  FaArrowRotateRight,
  FaCircleInfo,
  FaHouse,
  FaPlay,
  FaRightFromBracket,
} from 'react-icons/fa6';
import { RiGameFill } from 'react-icons/ri';
import { joinGame, leaveGameRequest } from '@/app/lib/games';
import {
  RoomLoadingCard,
  RoomStatusCard,
} from '../_components/room-status-card';

const JoinClient = () => {
  const { code } = useParams<{ code: string }>();
  const roomCode = decodeURIComponent(code ?? '').trim().toUpperCase();
  const router = useTransitionRouter();
  const routerRef = useRef(router);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const [isJoining, setIsJoining] = useState(true);
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeCode, setActiveCode] = useState<string | null>(null);

  const attemptJoin = useCallback(async () => {
    if (!roomCode) {
      routerRef.current.replace('/');
      return;
    }

    setIsJoining(true);
    setError(null);
    setActiveCode(null);

    const result = await joinGame(roomCode);

    if (result.ok) {
      routerRef.current.replace('/play');
      return;
    }

    if (result.status === 401) {
      routerRef.current.replace(
        `/auth/login?next=${encodeURIComponent(`/play/${roomCode}`)}`,
      );
      return;
    }

    setError(result.message);
    setActiveCode(result.activeCode ?? null);
    setIsJoining(false);
  }, [roomCode]);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      if (!roomCode) {
        routerRef.current.replace('/');
        return;
      }

      setIsJoining(true);
      setError(null);
      setActiveCode(null);

      const result = await joinGame(roomCode);
      if (cancelled) return;

      if (result.ok) {
        routerRef.current.replace('/play');
        return;
      }

      if (result.status === 401) {
        routerRef.current.replace(
          `/auth/login?next=${encodeURIComponent(`/play/${roomCode}`)}`,
        );
        return;
      }

      setError(result.message);
      setActiveCode(result.activeCode ?? null);
      setIsJoining(false);
    }

    void run();

    return () => {
      cancelled = true;
    };
  }, [roomCode]);

  async function handleLeaveAndJoin() {
    if (isLeaving) return;
    setIsLeaving(true);
    const leaveRes = await leaveGameRequest();
    setIsLeaving(false);

    if (leaveRes.ok) {
      await attemptJoin();
      return;
    }

    if (leaveRes.status === 401) {
      routerRef.current.replace(
        `/auth/login?next=${encodeURIComponent(`/play/${roomCode}`)}`,
      );
      return;
    }

    setError(leaveRes.message);
  }

  if (isJoining && !error) {
    return (
      <RoomLoadingCard>
        Входим в комнату{' '}
        <span className="font-code font-semibold tracking-wider">
          {roomCode}
        </span>
        …
      </RoomLoadingCard>
    );
  }

  return (
    <RoomStatusCard
      icon={
        activeCode ? (
          <RiGameFill className="size-5" />
        ) : (
          <FaCircleInfo className="size-5" />
        )
      }
      iconClassName={
        activeCode
          ? 'bg-status-warning-bg/85 border-status-warning/20 text-status-warning'
          : 'bg-status-danger-bg/85 border-status-danger/20 text-status-danger'
      }
      title={activeCode ? 'Вы уже в активной игре' : 'Не удалось войти'}
      description={error}
      extra={
        activeCode ? (
          <div className="mt-1 inline-flex items-center gap-2 rounded-xl bg-bg-raised/70 border border-fg/10 px-3 py-1.5">
            <span className="text-xs text-fg-muted">Комната</span>
            <span className="font-code text-sm font-semibold tracking-widest text-fg">
              {activeCode}
            </span>
          </div>
        ) : null
      }
      actions={
        activeCode ? (
          <div className="w-full flex flex-col gap-2.5 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
              <Button
                isDisabled={isLeaving}
                onPress={() => router.replace('/play')}
                className="w-full h-11 rounded-xl text-sm font-medium gap-2 bg-accent text-accent-foreground hover:bg-accent-hover"
              >
                <FaPlay className="size-3" />
                <span>Продолжить</span>
              </Button>
              <Button
                isDisabled={isLeaving}
                onPress={() => void handleLeaveAndJoin()}
                className="w-full h-11 rounded-xl text-sm font-medium gap-2 bg-status-danger-bg border border-status-danger/20 text-status-danger hover:bg-status-danger-bg-hover hover:border-status-danger/35"
              >
                <FaRightFromBracket className="size-3.5" />
                <span>{isLeaving ? 'Выходим…' : 'Выйти и войти'}</span>
              </Button>
            </div>
            <Button
              isDisabled={isLeaving}
              onPress={() => router.replace('/')}
              className="w-full h-10 rounded-xl text-sm font-medium gap-2 bg-transparent hover:bg-fg/5 text-fg-muted hover:text-fg"
            >
              <FaHouse className="size-3.5" />
              <span>На главную</span>
            </Button>
          </div>
        ) : (
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            <Button
              onPress={() => void attemptJoin()}
              className="w-full h-11 rounded-xl text-sm font-medium gap-2 bg-accent text-accent-foreground hover:bg-accent-hover"
            >
              <FaArrowRotateRight className="size-3.5" />
              <span>Повторить</span>
            </Button>
            <Button
              onPress={() => router.replace('/')}
              className="w-full h-11 rounded-xl text-sm font-medium gap-2 bg-bg-raised/80 border border-fg/10 text-fg hover:bg-bg-subtle"
            >
              <FaHouse className="size-3.5" />
              <span>На главную</span>
            </Button>
          </div>
        )
      }
    />
  );
};

export default JoinClient;
