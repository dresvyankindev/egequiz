'use client';

import { Button } from '@heroui/react';
import { motion } from 'framer-motion';
import { useTransitionRouter } from 'next-transition-router';
import {
  FaArrowRotateRight,
  FaCircleInfo,
  FaDoorClosed,
  FaHouse,
  FaUserSlash,
} from 'react-icons/fa6';
import { useGameRoom } from '@/app/hooks/use-game-room';
import { GameClient } from './_components/game-client';
import { RoomLoadingCard, RoomStatusCard } from './_components/room-status-card';

export default function PlayPage() {
  const router = useTransitionRouter();
  const {
    room,
    me,
    phase,
    countdown,
    question,
    answeredUserIds,
    myAnswer,
    review,
    finished,
    chatMessages,
    isHost,
    isConnected,
    isLoading,
    isLeaving,
    isStarting,
    error,
    roomExit,
    retry,
    leave,
    startGame,
    updateSettings,
    kickPlayer,
    submitAnswer,
    sendChatMessage,
  } = useGameRoom();

  if (roomExit) {
    const isKicked = roomExit.reason === 'kicked';
    return (
      <RoomStatusCard
        animated
        icon={
          isKicked ? (
            <FaUserSlash className="size-5" />
          ) : (
            <FaDoorClosed className="size-5" />
          )
        }
        iconClassName={
          isKicked
            ? 'bg-status-danger-bg/85 border-status-danger/20 text-status-danger'
            : 'bg-status-warning-bg/85 border-status-warning/20 text-status-warning'
        }
        title={isKicked ? 'Вас исключили из комнаты' : 'Комната закрыта'}
        description={roomExit.message}
        actions={
          <Button
            onPress={() => router.replace('/')}
            className="w-full h-11 rounded-xl text-sm font-medium gap-2 bg-accent text-accent-foreground hover:bg-accent-hover mt-1"
          >
            <FaHouse className="size-3.5" />
            <span>На главную</span>
          </Button>
        }
      />
    );
  }

  if (isLoading) {
    return <RoomLoadingCard>Подключение к комнате…</RoomLoadingCard>;
  }

  if (!room) {
    return (
      <RoomStatusCard
        animated
        icon={<FaCircleInfo className="size-5" />}
        iconClassName="bg-status-danger-bg/85 border-status-danger/20 text-status-danger"
        title="Комната недоступна"
        description={error ?? 'Не удалось подключиться к комнате.'}
        actions={
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-1">
            <Button
              onPress={retry}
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
        }
      />
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
    >
      <GameClient
        key={room.code}
        room={room}
        me={me}
        phase={phase}
        countdown={countdown}
        question={question}
        answeredUserIds={answeredUserIds}
        myAnswer={myAnswer}
        review={review}
        finished={finished}
        chatMessages={chatMessages}
        isHost={isHost}
        isConnected={isConnected}
        isLeaving={isLeaving}
        isStarting={isStarting}
        error={error}
        onLeave={leave}
        onStartGame={startGame}
        onUpdateSettings={updateSettings}
        onKickPlayer={kickPlayer}
        onSubmitAnswer={submitAnswer}
        onSendChatMessage={sendChatMessage}
      />
    </motion.div>
  );
}
