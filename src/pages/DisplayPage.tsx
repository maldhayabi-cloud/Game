import React, { useEffect, useRef, useState } from 'react';
import { useRoomSocket } from '../hooks/useRoomSocket';
import { DisplayArena } from '../components/DisplayArena';
import { soundEngine } from '../lib/sound';
import type { PublicRoomState } from '../../shared/types';

interface DisplayPageProps {
  roomCode: string;
  onNavigate: (path: string) => void;
}

export const DisplayPage: React.FC<DisplayPageProps> = ({ roomCode, onNavigate }) => {
  const hostSecret = sessionStorage.getItem(`shoofha_host_${roomCode.toUpperCase()}`) || undefined;
  const {
    state,
    wsConnected,
    error,
    displayTimers,
    notifyImageReady,
    notifyImageError,
  } = useRoomSocket<PublicRoomState>({
    roomCode: roomCode.toUpperCase(),
    role: 'display',
    token: hostSecret,
  });

  const [localMuted, setLocalMuted] = useState(false);
  const lastEventTsRef = useRef<number>(0);
  const lastWarningSecRef = useRef<number>(-1);

  const effectiveSound = Boolean(state?.settings.soundEnabled) && !localMuted;

  // Keep page <title> completely clean (never expose answer in <title>)
  useEffect(() => {
    document.title = 'شوفها واعرفها — شاشة العرض';
  }, []);

  // Trigger audio cues on authoritative state events
  useEffect(() => {
    if (!state) return;
    if (state.lastEventTimestamp && state.lastEventTimestamp !== lastEventTsRef.current) {
      lastEventTsRef.current = state.lastEventTimestamp;
      if (state.lastEventType === 'correct') soundEngine.playCorrect(effectiveSound);
      else if (state.lastEventType === 'skip') soundEngine.playSkip(effectiveSound);
      else if (state.lastEventType === 'round_end') soundEngine.playRoundEnd(effectiveSound);
      else if (state.lastEventType === 'match_end') soundEngine.playVictory(effectiveSound);
    }
  }, [state, effectiveSound]);

  // Subtle warning tick at <= 10s
  useEffect(() => {
    if (!state || !state.timerRunning) {
      lastWarningSecRef.current = -1;
      return;
    }
    const activeMs = state.activeTeam === 1 ? displayTimers.t1 : displayTimers.t2;
    const sec = Math.ceil(activeMs / 1000);
    if (sec <= 10 && sec > 0 && sec !== lastWarningSecRef.current) {
      lastWarningSecRef.current = sec;
      soundEngine.playWarningTick(effectiveSound);
    }
  }, [state, displayTimers, effectiveSound]);

  const handleApprovePairing = async (requestId: string, approve: boolean) => {
    if (!hostSecret) return;
    soundEngine.unlock();
    await fetch(`/api/rooms/${roomCode.toUpperCase()}/pair/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hostSecret, requestId, approve }),
    });
  };

  const handleRefreshPair = async () => {
    if (!hostSecret) return;
    await fetch(`/api/rooms/${roomCode.toUpperCase()}/pair/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hostSecret }),
    });
  };

  if (error) {
    return (
      <main className="max-w-lg mx-auto px-4 py-16 text-center space-y-5">
        <h1 className="text-2xl font-black text-white">تعذر فتح الغرفة</h1>
        <p className="text-rose-300 text-sm">{error}</p>
        <button
          type="button"
          onClick={() => onNavigate('/setup')}
          className="px-6 py-3 rounded-xl bg-violet-600 text-white font-bold cursor-pointer"
        >
          إنشاء غرفة جديدة
        </button>
      </main>
    );
  }

  if (!state) {
    return (
      <main className="min-h-[80vh] flex items-center justify-center text-slate-300">
        جاري الاتصال بغرفة العرض {roomCode.toUpperCase()}...
      </main>
    );
  }

  return (
    <DisplayArena
      state={state}
      displayTimers={displayTimers}
      wsConnected={wsConnected}
      hostSecret={hostSecret}
      onImageReady={notifyImageReady}
      onImageError={notifyImageError}
      onApprovePairing={handleApprovePairing}
      onRefreshPairToken={handleRefreshPair}
      soundMuted={localMuted}
      onToggleSound={() => {
        soundEngine.unlock();
        setLocalMuted(v => !v);
      }}
    />
  );
};
