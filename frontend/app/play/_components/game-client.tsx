'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button, Spinner } from '@heroui/react';
import { BiSolidMessageSquareDetail } from 'react-icons/bi';
import { useMobileKeyboardOpen } from '@/app/hooks/use-mobile-keyboard-open';
import { setCurrentGamePhase, type AuthMeUser } from '@/app/lib/games';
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
} from '@/app/lib/socket';
import { CountdownView } from './countdown-view';
import { GameDrawer, type DrawerTab } from './drawer/game-drawer';
import { GameBackground } from './game-background';
import { LobbyView } from './lobby/lobby-view';
import { QuestionView } from './question/question-view';
import {
  ReportExerciseModal,
  type ReportTarget,
} from './report-exercise-modal';
import { GameResultsView } from './results/game-results-view';
import { RoundReviewView } from './review/round-review-view';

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

export const GameClient: React.FC<GameClientProps> = ({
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
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('players');
  const [seenMessageIds, setSeenMessageIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [reportedIds, setReportedIds] = useState<Set<number>>(() => new Set());
  const isKbdOpened = useMobileKeyboardOpen();

  const markAllMessagesRead = useCallback(() => {
    setSeenMessageIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const msg of chatMessages) {
        if (!next.has(msg.id)) {
          next.add(msg.id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [chatMessages]);

  const handleDrawerOpenChange = useCallback(
    (open: boolean) => {
      if (drawerTab === 'chat') {
        markAllMessagesRead();
      }
      setIsDrawerOpen(open);
    },
    [drawerTab, markAllMessagesRead],
  );

  const handleDrawerTabChange = useCallback(
    (tab: DrawerTab) => {
      if (drawerTab === 'chat' || tab === 'chat') {
        markAllMessagesRead();
      }
      setDrawerTab(tab);
    },
    [drawerTab, markAllMessagesRead],
  );

  useEffect(() => {
    setReportTarget(null);
    setReportedIds(new Set());
  }, [room.code]);

  useEffect(() => {
    setCurrentGamePhase(phase);
    return () => setCurrentGamePhase(null);
  }, [phase]);

  const isChatVisible = isDrawerOpen && drawerTab === 'chat';
  const unreadCount = useMemo(() => {
    if (isChatVisible) return 0;
    let count = 0;
    for (const msg of chatMessages) {
      if (msg.userId === me?.id) continue;
      if (!seenMessageIds.has(msg.id)) {
        count += 1;
      }
    }
    return count;
  }, [isChatVisible, chatMessages, me?.id, seenMessageIds]);

  const viewKey =
    phase === 'COUNTDOWN'
      ? `countdown-${countdown?.roundIndex ?? 0}`
      : phase === 'QUESTION'
        ? `question-${question?.roundIndex ?? 0}`
        : phase === 'REVIEW'
          ? `review-${review?.roundIndex ?? 0}`
          : phase;

  return (
    <main className="min-h-dvh relative overflow-x-hidden">
      <GameBackground speed={phase === 'QUESTION' ? 0 : 0.6} />

      <AnimatePresence>
        {!isConnected && (
          <motion.div
            key="reconnecting-toast"
            initial={{ opacity: 0, y: -12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.95 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed top-[78px] inset-x-0 z-30 flex justify-center px-4"
          >
            <div className="inline-flex items-center gap-2.5 rounded-full bg-bg-ascend/80 backdrop-blur-2xl backdrop-saturate-150 border border-status-warning/30 px-4 py-2 shadow-lg text-xs sm:text-sm font-medium text-fg">
              <Spinner size="sm" />
              <span>Переподключение…</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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
            <LobbyView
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
        onOpenChange={handleDrawerOpenChange}
        activeTab={drawerTab}
        onTabChange={handleDrawerTabChange}
        unreadCount={unreadCount}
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

      {!isKbdOpened && (
        <div className="pointer-events-none fixed bottom-0 py-5 container inset-x-0 px-4 mx-auto flex justify-end z-30">
          <Button
            onPress={() => handleDrawerOpenChange(!isDrawerOpen)}
            aria-label="Чат и игроки"
            className="pointer-events-auto relative rounded-2xl bg-bg-ascend/75 hover:bg-bg-ascend/90 backdrop-blur-2xl backdrop-saturate-150 border border-fg/12 text-fg shadow-lg px-3.5 py-3 sm:py-2.5 h-max items-center justify-center gap-2"
          >
            <BiSolidMessageSquareDetail className="size-4.5 shrink-0" />
            <span className="text-sm font-medium max-sm:hidden">
              Чат и игроки
            </span>
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 sm:static sm:ml-0.5 min-w-5 h-5 px-1.5 rounded-full bg-status-danger text-white text-[11px] font-code font-semibold inline-flex items-center justify-center shadow-sm">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Button>
        </div>
      )}
    </main>
  );
};
