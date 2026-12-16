'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import { AnimatePresence, motion } from 'framer-motion';
import { setCurrentGamePhase, type AuthMeUser } from '../lib/games';
import type {
  ChatMessagePayload,
  CountdownPayload,
  GameFinishedPayload,
  GamePhase,
  MyAnswerState,
  QuestionPhasePayload,
  RoomState,
  RoundReviewPayload,
  SubmitAnswerAck,
  UpdateGameSettingsPayload,
} from '../lib/socket';
import LobbyClient from './lobby-client';
import CountdownView from './countdown-view';
import QuestionView from './question-view';
import GameDrawer from './game-drawer';
import ReportExerciseModal, {
  type ReportTarget,
} from './report-exercise-modal';
import { GameResultsView, RoundReviewView } from './results-view';
import { Button, Drawer, Kbd } from '@heroui/react';
import { BiSolidMessageSquareDetail } from 'react-icons/bi';
import { useMobileKeyboardOpen } from './useMobileKeyboardOpen';

const Background = dynamic(
  () => import('@paper-design/shaders-react').then((b) => b.MeshGradient),
  { ssr: false },
);

const DARK_COLORS = ['#0a0814', '#f4259c', '#2563eb', '#ff7b00'];
const LIGHT_COLORS = ['#ffffff', '#e879f9', '#38bdf8', '#2dd4bf'];

export interface GameClientProps {
  room: RoomState;
  me: AuthMeUser | null;
  phase: GamePhase;
  countdown: CountdownPayload | null;
  question: QuestionPhasePayload | null;
  answeredUserIds: number[];
  myAnswer: MyAnswerState | null;
  review: RoundReviewPayload | null;
  finished: GameFinishedPayload | null;
  chatMessages: ChatMessagePayload[];
  isHost: boolean;
  isConnected: boolean;
  isLeaving: boolean;
  isStarting: boolean;
  error: string | null;
  onLeave: () => void;
  onStartGame: () => void;
  onUpdateSettings: (patch: UpdateGameSettingsPayload) => void;
  onKickPlayer: (userId: number) => void;
  onSubmitAnswer: (answer: string) => Promise<SubmitAnswerAck>;
  onSendChatMessage: (text: string) => void;
}

const GameClient: React.FC<GameClientProps> = ({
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
  isLeaving,
  isStarting,
  error,
  onLeave,
  onStartGame,
  onUpdateSettings,
  onKickPlayer,
  onSubmitAnswer,
  onSendChatMessage,
}) => {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [reportedIds, setReportedIds] = useState<Set<number>>(() => new Set());
  const isKbdOpened = useMobileKeyboardOpen();

  useEffect(() => {
    setReportTarget(null);
    setReportedIds(new Set());
  }, [room.code]);

  useEffect(() => {
    setCurrentGamePhase(phase);
    return () => setCurrentGamePhase(null);
  }, [phase]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (
        e.code !== 'Tab' ||
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey
      ) {
        return;
      }

      if (document.querySelector('[data-slot="modal-dialog"]')) {
        return;
      }

      e.preventDefault();
      setIsDrawerOpen((prev) => !prev);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const viewKey =
    phase === 'COUNTDOWN'
      ? `countdown-${countdown?.roundIndex ?? 0}`
      : phase === 'QUESTION'
        ? `question-${question?.roundIndex ?? 0}`
        : phase === 'REVIEW'
          ? `review-${review?.roundIndex ?? 0}`
          : phase;

  return (
    <main className="min-h-screen relative overflow-x-hidden">
      <motion.div
        className="fixed inset-0 pointer-events-none -z-5"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ ease: 'easeInOut', duration: 1 }}
      >
        <Background
          className="w-full h-full"
          colors={isDark ? DARK_COLORS : LIGHT_COLORS}
          speed={phase === 'QUESTION' ? 0 : 0.6}
          distortion={1}
          swirl={1}
          grainMixer={0}
          grainOverlay={0}
        />
      </motion.div>

      <AnimatePresence mode="wait">
        {phase === 'WAITING' && (
          <motion.div
            key={viewKey}
            initial="initial"
            animate="animate"
            exit="exit"
            variants={{
              initial: {},
              animate: {},
              exit: { transition: { when: 'afterChildren' } },
            }}
          >
            <LobbyClient
              room={room}
              me={me}
              isHost={isHost}
              isConnected={isConnected}
              isLeaving={isLeaving}
              isStarting={isStarting}
              error={error}
              onLeave={onLeave}
              onStartGame={onStartGame}
              onUpdateSettings={onUpdateSettings}
              onKickPlayer={onKickPlayer}
            />
          </motion.div>
        )}

        {phase === 'COUNTDOWN' && countdown && (
          <motion.div
            key={viewKey}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <CountdownView countdown={countdown} />
          </motion.div>
        )}

        {phase === 'QUESTION' && question && (
          <motion.div
            key={viewKey}
            initial="initial"
            animate="animate"
            exit="exit"
            variants={{
              initial: {},
              animate: {},
              exit: { transition: { when: 'afterChildren' } },
            }}
          >
            <QuestionView
              data={question}
              allowRetry={room.allowRetry}
              answeredCount={answeredUserIds.length}
              totalPlayers={room.players.length}
              myAnswer={myAnswer}
              error={error}
              isReported={reportedIds.has(question.question.exerciseId)}
              onSubmitAnswer={onSubmitAnswer}
              onReport={(draftAnswer) =>
                setReportTarget({
                  exerciseId: question.question.exerciseId,
                  userAnswer: draftAnswer,
                  defaultReason: 'BROKEN_FORMAT',
                })
              }
            />
          </motion.div>
        )}

        {phase === 'REVIEW' && review && (
          <motion.div
            key={viewKey}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <RoundReviewView
              review={review}
              myUserId={me?.id ?? null}
              isReported={reportedIds.has(review.exerciseId)}
              onReport={(myAnswerText) =>
                setReportTarget({
                  exerciseId: review.exerciseId,
                  userAnswer: myAnswerText,
                  defaultReason: 'WRONG_ANSWER',
                })
              }
            />
          </motion.div>
        )}

        {phase === 'FINISHED' && finished && (
          <motion.div
            key={viewKey}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <GameResultsView
              finished={finished}
              myUserId={me?.id ?? null}
              onExit={onLeave}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <GameDrawer
        isOpen={isDrawerOpen}
        onOpenChange={setIsDrawerOpen}
        room={room}
        me={me}
        phase={phase}
        answeredUserIds={answeredUserIds}
        review={review}
        finished={finished}
        chatMessages={chatMessages}
        isHost={isHost}
        onKickPlayer={onKickPlayer}
        onSendChatMessage={onSendChatMessage}
      />

      <ReportExerciseModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onReported={(exerciseId) => {
          setReportedIds((prev) => {
            if (prev.has(exerciseId)) return prev;
            const next = new Set(prev);
            next.add(exerciseId);
            return next;
          });
        }}
      />

      {
        !isKbdOpened && (
          <div className="pointer-events-none fixed bottom-0 py-6 container inset-x-0 px-4 mx-auto flex justify-end z-100">
            <Button
              onClick={() => setIsDrawerOpen(p => !p)}
              className={'pointer-events-auto py-3 sm:py-2 h-max items-center justify-center'}
            >
              <BiSolidMessageSquareDetail />
              <span className='flex gap-2 items-center max-sm:hidden'>
                Чат/игроки
                <Kbd className='text-bg-ascend bg-fg-muted/25'>
                  <Kbd.Abbr keyValue='tab' />
                  <Kbd.Content className='text-xs font-code'>Tab</Kbd.Content>
                </Kbd>
              </span>
            </Button>
          </div>
        )
      }
    </main>
  );
};

export default GameClient;
