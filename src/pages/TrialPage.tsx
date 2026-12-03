import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, SkipForward, Pause, Play, RotateCcw, Flag } from 'lucide-react';
import { useRoomSocket } from '../hooks/useRoomSocket';
import { DisplayArena } from '../components/DisplayArena';
import { soundEngine } from '../lib/sound';
import { formatTimerMs } from '../lib/format';
import type { CategoryInfo, RefereeRoomState } from '../../shared/types';

interface TrialPageProps {
  roomCode?: string;
  onNavigate: (path: string) => void;
}

export const TrialPage: React.FC<TrialPageProps> = ({ roomCode: propRoomCode, onNavigate }) => {
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localMuted, setLocalMuted] = useState(false);

  const activeCode = propRoomCode?.toUpperCase() || '';
  const trialToken = activeCode ? sessionStorage.getItem(`shoofha_trial_token_${activeCode}`) || '' : '';

  const startQuickTrial = async () => {
    soundEngine.unlock();
    setCreating(true);
    setError(null);
    try {
      const catRes = await fetch('/api/categories');
      const catData = await catRes.json();
      const playable = ((catData.categories || []) as CategoryInfo[])
        .filter(c => c.approvedCount > 0)
        .slice(0, 4)
        .map(c => c.id);

      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'trial',
          settings: {
            team1: { id: 1, name: 'الفريق الأول', color: '#8B5CF6' },
            team2: { id: 2, name: 'الفريق الثاني', color: '#06B6D4' },
            initialTimeSec: 45,
            skipPenaltySec: 3,
            totalRounds: 3,
            difficulty: 'medium',
            selectedCategories: playable,
            soundEnabled: true,
            reducedMotion: false,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر بدء التجربة.');
        setCreating(false);
        return;
      }
      sessionStorage.setItem(`shoofha_host_${data.roomCode}`, data.hostSecret);
      sessionStorage.setItem(`shoofha_trial_token_${data.roomCode}`, data.refereeToken);
      onNavigate(`/trial/${data.roomCode}`);
    } catch {
      setError('تعذر الاتصال بالخادم.');
      setCreating(false);
    }
  };

  if (!activeCode) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-8 py-14 space-y-6">
        <div className="rounded-3xl bg-[#0D1628] border border-amber-400/35 p-8 space-y-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0 mt-1" />
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-black text-white">وضع التجربة على جهاز واحد</h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                صُمّم هذا الوضع لاختبار آلية اللعب والمؤقتات والصور على جهاز واحد. تنبيه: ستظهر الإجابة الصحيحة وأزرار الحكم على نفس الشاشة، لذلك يُستخدم هذا الوضع للتجربة فقط بينما اللعب الحقيقي يكون عبر الشاشة المشتركة + جوال الحكم.
              </p>
            </div>
          </div>

          {error && <p className="text-sm text-rose-300 font-bold">{error}</p>}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={creating}
              onClick={startQuickTrial}
              className="px-7 py-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-extrabold cursor-pointer disabled:opacity-50"
            >
              {creating ? 'جاري التجهيز...' : 'ابدأ تجربة سريعة الآن (45 ثانية)'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/setup')}
              className="px-6 py-3.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-bold cursor-pointer"
            >
              تخصيص الإعدادات أولاً
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <ActiveTrialSession
      roomCode={activeCode}
      token={trialToken}
      localMuted={localMuted}
      setLocalMuted={setLocalMuted}
      onNavigate={onNavigate}
    />
  );
};

const ActiveTrialSession: React.FC<{
  roomCode: string;
  token: string;
  localMuted: boolean;
  setLocalMuted: React.Dispatch<React.SetStateAction<boolean>>;
  onNavigate: (path: string) => void;
}> = ({ roomCode, token, localMuted, setLocalMuted, onNavigate }) => {
  const {
    refereeState: state,
    wsConnected,
    displayTimers,
    pendingAction,
    sendCommand,
    notifyImageReady,
    notifyImageError,
  } = useRoomSocket<RefereeRoomState>({
    roomCode,
    role: 'trial',
    token,
  });

  const lastEventTsRef = useRef<number>(0);
  const effectiveSound = Boolean(state?.settings.soundEnabled) && !localMuted;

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

  if (!state) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center text-slate-300">
        جاري تحميل جلسة التجربة...
      </div>
    );
  }

  const q = state.currentQuestion;
  const canJudge = state.phase === 'PLAYING' && !pendingAction && Boolean(q);

  return (
    <div className="max-w-[1500px] mx-auto px-3 sm:px-6 py-4 space-y-4">
      {/* Warning Banner */}
      <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-200">
        <div className="flex items-center gap-2 font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>وضع التجربة على جهاز واحد: الإجابة وأزرار الحكم ظاهرة هنا للتجربة فقط.</span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/setup')}
          className="text-xs font-extrabold underline hover:text-white cursor-pointer"
        >
          الانتقال للعب الحقيقي بشاشة وجوال حكم
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Shared Display Simulation */}
        <div className="xl:col-span-8 rounded-3xl overflow-hidden border border-white/10">
          <DisplayArena
            state={state}
            displayTimers={displayTimers}
            wsConnected={wsConnected}
            onImageReady={notifyImageReady}
            onImageError={notifyImageError}
            soundMuted={localMuted}
            onToggleSound={() => setLocalMuted(v => !v)}
            isTrial
          />
        </div>

        {/* Local Referee Controls */}
        <aside className="xl:col-span-4 rounded-3xl bg-[#0D1628] border border-white/10 p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <p className="text-xs font-bold text-cyan-400">لوحة الحكم المحلية</p>
              <p className="text-sm font-extrabold text-white">
                الدور: {state.activeTeam === 1 ? state.settings.team1.name : state.settings.team2.name}
              </p>
            </div>
            <div className="text-xs text-slate-400 tabular-nums">
              {formatTimerMs(displayTimers.t1)}ث / {formatTimerMs(displayTimers.t2)}ث
            </div>
          </div>

          {q && (state.phase === 'PLAYING' || state.phase === 'QUESTION_LOADING') && (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/35 p-4 space-y-2">
              <p className="text-xs font-bold text-emerald-300">الإجابة الصحيحة</p>
              <p className="text-2xl font-black text-white">{q.answer}</p>
              {q.acceptedAnswers.length > 0 && (
                <p className="text-xs text-slate-300">يُقبل أيضاً: {q.acceptedAnswers.join(' · ')}</p>
              )}
              {q.refereeNote && <p className="text-xs text-amber-200">ملاحظة: {q.refereeNote}</p>}
            </div>
          )}

          {state.phase === 'PAUSED' && state.pauseReason === 'CATEGORY_EMPTY' && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-amber-300">اختر تصنيفاً آخر:</p>
              {state.availableCategoriesInMatch
                .filter(c => c.remainingCount > 0)
                .map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => sendCommand('select_category', { categoryId: c.id })}
                    className="w-full rounded-xl bg-[#070D19] border border-white/15 px-4 py-2.5 text-right flex justify-between text-sm font-bold text-white cursor-pointer"
                  >
                    <span>{c.nameAr}</span>
                    <span className="text-cyan-300 tabular-nums">{c.remainingCount}</span>
                  </button>
                ))}
            </div>
          )}

          <div className="space-y-2.5">
            {state.phase === 'READY' && (
              <button
                type="button"
                disabled={pendingAction}
                onClick={() => sendCommand('start_round')}
                className="w-full h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-lg font-black cursor-pointer"
              >
                ابدأ الجولة
              </button>
            )}

            {(state.phase === 'PLAYING' || state.phase === 'QUESTION_LOADING') && (
              <>
                <button
                  type="button"
                  disabled={!canJudge}
                  onClick={() =>
                    q &&
                    sendCommand('correct', {
                      questionId: q.questionId,
                      stateVersion: state.stateVersion,
                    })
                  }
                  className="w-full h-16 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xl font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                >
                  <Check className="w-6 h-6" />
                  <span>صحيح</span>
                </button>

                <button
                  type="button"
                  disabled={!canJudge}
                  onClick={() =>
                    q &&
                    sendCommand('skip', {
                      questionId: q.questionId,
                      stateVersion: state.stateVersion,
                    })
                  }
                  className="w-full h-12 rounded-2xl bg-amber-500/20 border border-amber-400/50 text-amber-200 font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                >
                  <SkipForward className="w-5 h-5" />
                  <span>تخطي −{state.settings.skipPenaltySec} ثوانٍ</span>
                </button>
              </>
            )}

            {(state.phase === 'PLAYING' || state.phase === 'PAUSED') && state.pauseReason !== 'CATEGORY_EMPTY' && (
              <button
                type="button"
                disabled={pendingAction}
                onClick={() => sendCommand('toggle_pause')}
                className="w-full h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {state.phase === 'PAUSED' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                <span>{state.phase === 'PAUSED' ? 'استئناف' : 'إيقاف مؤقت'}</span>
              </button>
            )}

            {state.phase === 'ROUND_OVER' && (
              <button
                type="button"
                disabled={pendingAction}
                onClick={() => sendCommand('next_round')}
                className="w-full h-14 rounded-2xl bg-violet-600 hover:bg-violet-500 text-white text-lg font-black cursor-pointer"
              >
                بدء الجولة التالية
              </button>
            )}

            {state.phase === 'MATCH_OVER' ? (
              <button
                type="button"
                disabled={pendingAction}
                onClick={() => sendCommand('play_again')}
                className="w-full h-14 rounded-2xl bg-violet-600 hover:bg-violet-500 text-white text-lg font-black flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" />
                <span>إعادة اللعب بنفس الإعدادات</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={pendingAction}
                onClick={() => sendCommand('end_match')}
                className="w-full h-11 rounded-xl bg-rose-500/15 text-rose-200 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Flag className="w-4 h-4" />
                <span>إنهاء التجربة</span>
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
