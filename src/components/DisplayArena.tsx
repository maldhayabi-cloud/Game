import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, Copy, Check, RefreshCw, Volume2, VolumeX, Wifi, WifiOff, Loader2 } from 'lucide-react';
import type { PublicRoomState } from '../../shared/types';
import { formatTimerMs } from '../lib/format';
import { CategoryWheel } from './CategoryWheel';
import { QrCodeBox } from './QrCodeBox';
import { ConfettiBurst } from './ConfettiBurst';

interface DisplayArenaProps {
  state: PublicRoomState;
  displayTimers: { t1: number; t2: number };
  wsConnected: boolean;
  hostSecret?: string;
  onImageReady: (questionId: string, stateVersion: number) => void;
  onImageError: (questionId: string, stateVersion: number) => void;
  onApprovePairing?: (requestId: string, approve: boolean) => void;
  onRefreshPairToken?: () => void;
  soundMuted?: boolean;
  onToggleSound?: () => void;
  isTrial?: boolean;
}

export const DisplayArena: React.FC<DisplayArenaProps> = ({
  state,
  displayTimers,
  wsConnected,
  hostSecret,
  onImageReady,
  onImageError,
  onApprovePairing,
  onRefreshPairToken,
  soundMuted = false,
  onToggleSound,
  isTrial = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [loadedKey, setLoadedKey] = useState<string>('');

  const categoryNamesMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of state.availableCategoriesInMatch) {
      map[c.id] = c.nameAr;
    }
    return map;
  }, [state.availableCategoriesInMatch]);

  // Preload next 2 opaque media URLs silently
  useEffect(() => {
    state.preloadMediaUrls.forEach(url => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = url;
    });
  }, [state.preloadMediaUrls]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const pairUrl = state.pairToken
    ? `${window.location.origin}/referee?room=${encodeURIComponent(state.roomCode)}&pair=${encodeURIComponent(state.pairToken)}`
    : '';

  const copyPairUrl = async () => {
    if (!pairUrl) return;
    try {
      await navigator.clipboard.writeText(pairUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const t1Active = state.activeTeam === 1 && (state.phase === 'PLAYING' || state.phase === 'QUESTION_LOADING');
  const t2Active = state.activeTeam === 2 && (state.phase === 'PLAYING' || state.phase === 'QUESTION_LOADING');
  const t1Urgent = t1Active && state.timerRunning && displayTimers.t1 <= 10000;
  const t2Urgent = t2Active && state.timerRunning && displayTimers.t2 <= 10000;

  const q = state.currentQuestion;
  const activeKey = q ? `${q.questionId}:${state.stateVersion}` : '';

  const renderTeamHeaderCard = (
    team: { id: 1 | 2; name: string; color: string },
    remainingMs: number,
    isActive: boolean,
    isUrgent: boolean,
  ) => (
    <div
      className={`rounded-2xl px-4 py-3 sm:px-6 sm:py-4 border transition-all flex items-center justify-between gap-4 ${
        isUrgent ? 'timer-urgent border-amber-400 bg-amber-500/15' : ''
      }`}
      style={
        !isUrgent
          ? {
              borderColor: isActive ? team.color : 'rgba(255,255,255,0.1)',
              backgroundColor: isActive ? `${team.color}1F` : '#0D1628',
              boxShadow: isActive ? `0 0 28px ${team.color}25` : undefined,
            }
          : undefined
      }
    >
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2">
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{ backgroundColor: team.color }}
            aria-hidden="true"
          />
          <span className="text-base sm:text-xl font-extrabold text-white truncate">{team.name}</span>
        </div>
        <div className="text-xs font-bold">
          {isActive ? (
            <span className="text-amber-300">دوركم</span>
          ) : (
            <span className="text-slate-400">متوقف مؤقتاً</span>
          )}
        </div>
      </div>

      <div
        className={`font-timer text-4xl sm:text-5xl lg:text-6xl font-bold tabular-nums leading-none shrink-0 ${
          isUrgent ? 'text-amber-300' : isActive ? 'text-white' : 'text-slate-400'
        }`}
      >
        {formatTimerMs(remainingMs)}
      </div>
    </div>
  );

  return (
    <div
      ref={containerRef}
      className={`min-h-[calc(100dvh-4rem)] ${isTrial ? 'min-h-0' : ''} flex flex-col justify-between bg-[#070D19] text-slate-100 p-3 sm:p-6 gap-4 ${
        state.settings.reducedMotion ? 'reduced-motion' : ''
      }`}
    >
      <ConfettiBurst
        active={state.phase === 'MATCH_OVER'}
        reducedMotion={state.settings.reducedMotion}
        primaryColor={state.settings.team1.color}
        secondaryColor={state.settings.team2.color}
      />

      {/* TOP BAR: Team Timers & Round Info */}
      <header className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
        <div className="md:col-span-5">
          {renderTeamHeaderCard(state.settings.team1, displayTimers.t1, t1Active, t1Urgent)}
        </div>

        <div className="md:col-span-2 rounded-2xl bg-[#0D1628] border border-white/10 px-4 py-3 flex flex-col items-center justify-center text-center gap-1">
          <div className="text-xs font-bold text-slate-400 tabular-nums">
            الجولة {state.currentRound} من {state.settings.totalRounds}
          </div>
          <div className="text-sm sm:text-base font-extrabold text-white truncate max-w-full">
            {state.currentCategoryNameAr || 'بانتظار الاختيار'}
          </div>
        </div>

        <div className="md:col-span-5">
          {renderTeamHeaderCard(state.settings.team2, displayTimers.t2, t2Active, t2Urgent)}
        </div>
      </header>

      {/* CENTER STAGE */}
      <main className="flex-1 flex flex-col items-center justify-center min-h-[360px]">
        {state.phase === 'WAITING_FOR_REFEREE' && (
          <div className="w-full max-w-3xl rounded-3xl bg-[#0D1628] border border-white/10 p-6 sm:p-10 text-center space-y-6 shadow-2xl">
            <div className="space-y-2">
              <p className="text-sm font-bold text-cyan-400">الخطوة التالية: ربط جوال الحكم</p>
              <h1 className="text-2xl sm:text-3xl font-black text-white">
                امسح رمز الاستجابة السريعة من جوال الحكم
              </h1>
              <p className="text-sm text-slate-300">
                رمز الغرفة: <span className="font-timer font-bold text-white tracking-widest text-lg">{state.roomCode}</span>
              </p>
            </div>

            {pairUrl ? (
              <div className="flex flex-col items-center gap-4">
                <QrCodeBox value={pairUrl} size={220} />
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={copyPairUrl}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-bold text-white cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? 'تم نسخ رابط الحكم' : 'نسخ رابط الحكم'}</span>
                  </button>
                  {hostSecret && onRefreshPairToken && (
                    <button
                      type="button"
                      onClick={onRefreshPairToken}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/10 text-sm font-bold text-slate-200 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>تحديث رمز الاقتران</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-amber-300">تم استهلاك رمز الاقتران. اضغط «تحديث رمز الاقتران» لتوليد رمز جديد.</p>
            )}

            {state.pendingPairRequest && hostSecret && onApprovePairing && (
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/50 p-5 space-y-4">
                <div className="space-y-1">
                  <p className="text-base font-extrabold text-white">
                    طلب ربط جهاز حكم جديد: {state.pendingPairRequest.deviceLabel}
                  </p>
                  <p className="text-xs text-emerald-200">
                    هل تريد اعتماد هذا الجهاز للتحكم في الإجابات والوقت؟
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onApprovePairing(state.pendingPairRequest!.requestId, true)}
                    className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm cursor-pointer"
                  >
                    اعتماد الحكم
                  </button>
                  <button
                    type="button"
                    onClick={() => onApprovePairing(state.pendingPairRequest!.requestId, false)}
                    className="px-5 py-3 rounded-xl bg-rose-600/20 border border-rose-400/40 hover:bg-rose-600/30 text-rose-200 font-bold text-sm cursor-pointer"
                  >
                    رفض
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {state.phase === 'WHEEL_SPINNING' && state.wheelSpin && (
          <div className="w-full max-w-2xl rounded-3xl bg-[#0D1628] border border-white/10 p-8 flex flex-col items-center justify-center">
            <CategoryWheel
              wheelSpin={state.wheelSpin}
              categoryNames={categoryNamesMap}
              reducedMotion={state.settings.reducedMotion}
            />
          </div>
        )}

        {state.phase === 'READY' && (
          <div className="w-full max-w-2xl rounded-3xl bg-[#0D1628] border border-white/10 p-8 sm:p-12 text-center space-y-6">
            <p className="text-sm font-bold text-cyan-400">
              الجولة {state.currentRound} من {state.settings.totalRounds}
            </p>
            <h2 className="text-3xl sm:text-4xl font-black text-white">
              استعدوا! التصنيف: {state.currentCategoryNameAr}
            </h2>
            <p className="text-lg text-slate-300">
              يبدأ هذه الجولة:{' '}
              <span
                className="font-black"
                style={{
                  color: state.startingTeam === 1 ? state.settings.team1.color : state.settings.team2.color,
                }}
              >
                {state.startingTeam === 1 ? state.settings.team1.name : state.settings.team2.name}
              </span>
            </p>
            {!isTrial && (
              <p className="text-sm text-slate-400">
                في انتظار ضغط الحكم على «ابدأ الجولة»...
              </p>
            )}
          </div>
        )}

        {(state.phase === 'QUESTION_LOADING' || state.phase === 'PLAYING') && q && (
          <div className="w-full flex-1 flex flex-col items-center justify-center gap-4 max-w-6xl mx-auto">
            <h2 className="text-2xl sm:text-4xl font-black text-white text-center text-balance">
              {q.questionText}
            </h2>

            <div className="relative w-full flex-1 min-h-[300px] sm:min-h-[420px] max-h-[60vh] rounded-3xl bg-[#0D1628] border border-white/10 p-4 sm:p-6 flex items-center justify-center overflow-hidden shadow-2xl">
              {state.phase === 'QUESTION_LOADING' && loadedKey !== activeKey && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0D1628] z-10 text-slate-300 text-sm">
                  <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                  <span>جاري تجهيز الصورة (المؤقت متوقف)...</span>
                </div>
              )}

              <img
                key={activeKey}
                src={q.mediaUrl}
                alt="صورة التحدي الحالي"
                referrerPolicy="no-referrer"
                onLoad={() => {
                  setLoadedKey(activeKey);
                  if (state.phase === 'QUESTION_LOADING') {
                    onImageReady(q.questionId, state.stateVersion);
                  }
                }}
                onError={() => {
                  onImageError(q.questionId, state.stateVersion);
                }}
                className="max-w-full max-h-[54vh] w-auto h-auto object-contain rounded-2xl select-none"
              />
            </div>
          </div>
        )}

        {state.phase === 'PAUSED' && (
          <div className="w-full max-w-2xl rounded-3xl bg-[#0D1628] border border-amber-400/40 p-8 sm:p-10 text-center space-y-5">
            <h2 className="text-2xl sm:text-3xl font-black text-amber-300">
              {state.pauseReason === 'CONNECTION_LOST'
                ? 'تم إيقاف اللعب مؤقتاً لانقطاع الاتصال'
                : state.pauseReason === 'CATEGORY_EMPTY'
                  ? 'انتهت أسئلة هذا التصنيف'
                  : 'تم إيقاف الجولة مؤقتاً'}
            </h2>
            <p className="text-slate-300 text-base">
              {state.pauseReason === 'CONNECTION_LOST'
                ? 'توقف المؤقت تلقائياً للحفاظ على عدالة اللعب. سيتابع اللعب فور عودة الاتصال وتأكيد الحكم.'
                : state.pauseReason === 'CATEGORY_EMPTY'
                  ? 'توقف الوقت تلقائياً. يختار الحكم الآن تصنيفاً متاحاً آخر لاستكمال الجولة.'
                  : 'المؤقت متوقف حالياً، بانتظار استئناف الحكم.'}
            </p>
            {state.pendingPairRequest && hostSecret && onApprovePairing && (
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/50 p-4 space-y-3">
                <p className="text-sm font-bold text-white">
                  طلب إعادة ربط الحكم: {state.pendingPairRequest.deviceLabel}
                </p>
                <div className="flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onApprovePairing(state.pendingPairRequest!.requestId, true)}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
                  >
                    اعتماد
                  </button>
                  <button
                    type="button"
                    onClick={() => onApprovePairing(state.pendingPairRequest!.requestId, false)}
                    className="px-4 py-2.5 rounded-xl bg-rose-600/20 text-rose-200 font-bold text-sm cursor-pointer"
                  >
                    رفض
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {state.phase === 'ROUND_OVER' && (
          <div className="w-full max-w-2xl rounded-3xl bg-[#0D1628] border border-white/10 p-8 sm:p-10 text-center space-y-6">
            {(() => {
              const lastRound = state.roundHistory[state.roundHistory.length - 1];
              const winner = lastRound?.winnerTeam === 1 ? state.settings.team1 : state.settings.team2;
              return (
                <>
                  <p className="text-sm font-bold text-cyan-400">
                    انتهت الجولة {state.currentRound}
                  </p>
                  <h2 className="text-3xl sm:text-4xl font-black text-white">
                    فاز بالجولة:{' '}
                    <span style={{ color: winner.color }}>{winner.name}</span>
                  </h2>
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div className="rounded-2xl bg-[#070D19] border border-white/10 p-4">
                      <p className="text-sm font-bold text-slate-300">{state.settings.team1.name}</p>
                      <p className="font-timer text-3xl font-bold text-white tabular-nums mt-1">
                        {formatTimerMs(state.team1RemainingMs)} ث
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#070D19] border border-white/10 p-4">
                      <p className="text-sm font-bold text-slate-300">{state.settings.team2.name}</p>
                      <p className="font-timer text-3xl font-bold text-white tabular-nums mt-1">
                        {formatTimerMs(state.team2RemainingMs)} ث
                      </p>
                    </div>
                  </div>
                  {!isTrial && (
                    <p className="text-sm text-slate-400">
                      في انتظار بدء الحكم للجولة التالية...
                    </p>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {state.phase === 'MATCH_OVER' && (
          <div className="w-full max-w-3xl rounded-3xl bg-[#0D1628] border border-white/15 p-8 sm:p-12 text-center space-y-6 shadow-2xl">
            <p className="text-sm font-bold text-amber-300">النتيجة النهائية للمباراة</p>
            {(() => {
              const w1 = state.roundsWon[1];
              const w2 = state.roundsWon[2];
              const winner =
                w1 > w2 ? state.settings.team1 : w2 > w1 ? state.settings.team2 : null;
              return (
                <>
                  <h2 className="text-3xl sm:text-5xl font-black text-white">
                    {winner ? (
                      <>
                        البطل: <span style={{ color: winner.color }}>{winner.name}</span>
                      </>
                    ) : (
                      'انتهت المباراة بالتعادل'
                    )}
                  </h2>
                  <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
                    <div className="rounded-2xl bg-[#070D19] border border-white/10 p-5">
                      <p className="font-bold text-slate-200">{state.settings.team1.name}</p>
                      <p className="font-timer text-4xl font-black text-white tabular-nums mt-2">{w1}</p>
                    </div>
                    <div className="rounded-2xl bg-[#070D19] border border-white/10 p-5">
                      <p className="font-bold text-slate-200">{state.settings.team2.name}</p>
                      <p className="font-timer text-4xl font-black text-white tabular-nums mt-2">{w2}</p>
                    </div>
                  </div>

                  {state.roundHistory.length > 0 && (
                    <div className="space-y-2 text-right max-w-lg mx-auto pt-2">
                      {state.roundHistory.map(r => (
                        <div
                          key={r.roundNumber}
                          className="flex items-center justify-between text-xs sm:text-sm text-slate-300 border-b border-white/10 pb-2"
                        >
                          <span>
                            الجولة {r.roundNumber} · {r.categoryNameAr}
                          </span>
                          <span className="font-bold text-white">
                            فوز: {r.winnerTeam === 1 ? state.settings.team1.name : state.settings.team2.name}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}
      </main>

      {/* BOTTOM BAR */}
      <footer className="rounded-2xl bg-[#0D1628] border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm">
        {/* Rounds won */}
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-200">{state.settings.team1.name}:</span>
            <div className="flex items-center gap-1.5">
              {Array.from({ length: state.settings.totalRounds }).map((_, i) => (
                <span
                  key={i}
                  className="w-3 h-3 rounded-full border border-white/25"
                  style={{
                    backgroundColor: i < state.roundsWon[1] ? state.settings.team1.color : 'transparent',
                  }}
                />
              ))}
            </div>
            <span className="font-timer font-bold text-white tabular-nums">({state.roundsWon[1]})</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-200">{state.settings.team2.name}:</span>
            <div className="flex items-center gap-1.5">
              {Array.from({ length: state.settings.totalRounds }).map((_, i) => (
                <span
                  key={i}
                  className="w-3 h-3 rounded-full border border-white/25"
                  style={{
                    backgroundColor: i < state.roundsWon[2] ? state.settings.team2.color : 'transparent',
                  }}
                />
              ))}
            </div>
            <span className="font-timer font-bold text-white tabular-nums">({state.roundsWon[2]})</span>
          </div>
        </div>

        {/* Connection + Fullscreen */}
        <div className="flex items-center gap-3">
          {!isTrial && (
            <div className="flex items-center gap-2 text-slate-300">
              {wsConnected && state.refereeConnected ? (
                <>
                  <Wifi className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-300 font-bold">الحكم متصل</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-4 h-4 text-amber-400" />
                  <span className="text-amber-300 font-bold">
                    {state.refereePaired ? 'بانتظار عودة اتصال الحكم' : 'بانتظار ربط الحكم'}
                  </span>
                </>
              )}
            </div>
          )}

          {hostSecret && onRefreshPairToken && !isTrial && state.phase !== 'WAITING_FOR_REFEREE' && (
            <button
              type="button"
              onClick={onRefreshPairToken}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
            >
              إعادة ربط الحكم
            </button>
          )}

          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundMuted ? 'تفعيل الصوت' : 'كتم الصوت'}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
            >
              {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label="ملء الشاشة"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 font-bold text-xs cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span>{isFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
