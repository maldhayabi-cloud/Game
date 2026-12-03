import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  SkipForward,
  Pause,
  Play,
  Flag,
  Wifi,
  WifiOff,
  RotateCcw,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import { useRoomSocket } from '../hooks/useRoomSocket';
import { formatTimerMs } from '../lib/format';
import type { RefereeRoomState } from '../../shared/types';

interface RefereePageProps {
  onNavigate: (path: string) => void;
}

export const RefereePage: React.FC<RefereePageProps> = ({ onNavigate }) => {
  const params = new URLSearchParams(window.location.search);
  const initialRoom = (params.get('room') || '').toUpperCase();
  const initialPair = params.get('pair') || '';

  const [roomInput, setRoomInput] = useState(initialRoom);
  const [pairInput, setPairInput] = useState(initialPair);
  const [deviceLabel, setDeviceLabel] = useState('جوال الحكم');
  const [roomCode, setRoomCode] = useState(initialRoom);
  const [refereeToken, setRefereeToken] = useState<string>(() =>
    initialRoom ? sessionStorage.getItem(`shoofha_ref_${initialRoom}`) || '' : '',
  );

  const [pairStatus, setPairStatus] = useState<'idle' | 'requesting' | 'waiting_approval' | 'rejected'>('idle');
  const [pairError, setPairError] = useState<string | null>(null);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);

  const waiterWsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    document.title = 'أنت الحكم — شوفها واعرفها';
  }, []);

  useEffect(() => {
    return () => {
      waiterWsRef.current?.close();
    };
  }, []);

  const requestPair = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const code = roomInput.trim().toUpperCase();
    const pToken = pairInput.trim();
    if (!code || !pToken) {
      setPairError('يرجى إدخال رمز الغرفة ورمز الاقتران من شاشة العرض.');
      return;
    }
    setRoomCode(code);
    setPairStatus('requesting');
    setPairError(null);

    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/pair/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairToken: pToken, deviceLabel }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPairStatus('idle');
        setPairError(data.error || 'تعذر إرسال طلب الربط.');
        return;
      }

      setPairStatus('waiting_approval');
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      waiterWsRef.current = ws;
      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'join',
            roomCode: code,
            role: 'pairing_waiter',
            requestId: data.requestId,
          }),
        );
      };
      ws.onmessage = (evt) => {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'pair_approved' && msg.refereeToken) {
          sessionStorage.setItem(`shoofha_ref_${code}`, msg.refereeToken);
          setRefereeToken(msg.refereeToken);
          setPairStatus('idle');
          ws.close();
        } else if (msg.type === 'pair_rejected') {
          setPairStatus('rejected');
          setPairError('تم رفض طلب الربط من الشاشة الرئيسية.');
          ws.close();
        }
      };
    } catch {
      setPairStatus('idle');
      setPairError('تعذر الاتصال بالخادم.');
    }
  };

  const {
    refereeState: state,
    wsConnected,
    error,
    unauthorized,
    pendingAction,
    displayTimers,
    sendCommand,
  } = useRoomSocket<RefereeRoomState>({
    roomCode,
    role: 'referee',
    token: refereeToken || undefined,
  });

  // Pairing Screen if not yet paired
  if (!refereeToken || unauthorized) {
    return (
      <main className="min-h-dvh bg-[#070D19] px-4 py-8 flex items-center justify-center">
        <div className="w-full max-w-md rounded-3xl bg-[#0D1628] border border-white/10 p-6 space-y-6">
          <div className="space-y-2 text-center">
            <p className="text-xs font-bold text-cyan-400">شوفها واعرفها</p>
            <h1 className="text-2xl font-black text-white">دخول جهاز الحكم</h1>
            <p className="text-sm text-slate-300">
              أرسل طلب الاعتماد للشاشة الرئيسية للحصول على صلاحيات إدارة الجولة والإجابات.
            </p>
          </div>

          {(pairError || unauthorized) && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 p-3 text-sm text-rose-200 font-semibold">
              {unauthorized ? 'انتهت جلسة الحكم أو تم استبدالها. امسح رمز QR الجديد.' : pairError}
            </div>
          )}

          {pairStatus === 'waiting_approval' ? (
            <div className="rounded-2xl bg-cyan-500/10 border border-cyan-400/40 p-6 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-cyan-400 mx-auto" />
              <p className="font-bold text-white">في انتظار موافقة الشاشة الرئيسية...</p>
              <p className="text-xs text-slate-300">
                اضغط «اعتماد الحكم» على شاشة العرض لتفعيل التحكم فوراً.
              </p>
            </div>
          ) : (
            <form onSubmit={requestPair} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="ref-room" className="block text-xs font-bold text-slate-300">
                  رمز الغرفة
                </label>
                <input
                  id="ref-room"
                  type="text"
                  value={roomInput}
                  onChange={e => setRoomInput(e.target.value.toUpperCase())}
                  placeholder="مثال: K7M4P2"
                  className="w-full rounded-xl bg-[#070D19] border border-white/15 px-4 py-3 text-white font-timer font-bold uppercase tracking-widest focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ref-pair" className="block text-xs font-bold text-slate-300">
                  رمز الاقتران المؤقت (يأتي تلقائياً مع QR)
                </label>
                <input
                  id="ref-pair"
                  type="text"
                  value={pairInput}
                  onChange={e => setPairInput(e.target.value)}
                  className="w-full rounded-xl bg-[#070D19] border border-white/15 px-4 py-3 text-white font-timer text-sm focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ref-label" className="block text-xs font-bold text-slate-300">
                  اسم الجهاز الظاهر للشاشة
                </label>
                <input
                  id="ref-label"
                  type="text"
                  maxLength={40}
                  value={deviceLabel}
                  onChange={e => setDeviceLabel(e.target.value)}
                  className="w-full rounded-xl bg-[#070D19] border border-white/15 px-4 py-3 text-white font-bold text-sm focus:outline-none focus:border-cyan-400"
                />
              </div>

              <button
                type="submit"
                disabled={pairStatus === 'requesting'}
                className="w-full h-13 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-extrabold text-base cursor-pointer disabled:opacity-50"
              >
                {pairStatus === 'requesting' ? 'جاري الإرسال...' : 'طلب الاعتماد كحكم'}
              </button>
            </form>
          )}
        </div>
      </main>
    );
  }

  if (!state) {
    return (
      <main className="min-h-dvh bg-[#070D19] flex items-center justify-center text-slate-300 p-4">
        جاري مزامنة حالة المباراة...
      </main>
    );
  }

  const activeTeamObj = state.activeTeam === 1 ? state.settings.team1 : state.settings.team2;
  const q = state.currentQuestion;
  const canJudge = state.phase === 'PLAYING' && !pendingAction && Boolean(q);

  return (
    <div className="min-h-dvh bg-[#070D19] text-slate-100 flex flex-col justify-between max-w-md mx-auto px-4 pt-3 pb-5 gap-3">
      {/* Compact Top Bar */}
      <header className="flex items-center justify-between gap-2 rounded-2xl bg-[#0D1628] border border-white/10 px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldAlert className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-sm font-black text-white truncate">أنت الحكم</span>
          <span className="text-xs text-slate-400 font-timer">· {state.roomCode}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {wsConnected && state.displayConnected ? (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
              <Wifi className="w-3.5 h-3.5" />
              متصل
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
              <WifiOff className="w-3.5 h-3.5" />
              منقطع
            </span>
          )}

          {(state.phase === 'PLAYING' || state.phase === 'PAUSED') && state.pauseReason !== 'CATEGORY_EMPTY' && (
            <button
              type="button"
              disabled={pendingAction}
              onClick={() => sendCommand('toggle_pause')}
              aria-label={state.phase === 'PAUSED' ? 'استئناف' : 'إيقاف مؤقت'}
              className="p-2 rounded-xl bg-white/10 text-white cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              {state.phase === 'PAUSED' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          )}

          {state.phase !== 'MATCH_OVER' && (
            <button
              type="button"
              onClick={() => setConfirmEndOpen(true)}
              aria-label="إنهاء المباراة"
              className="p-2 rounded-xl bg-rose-500/15 text-rose-300 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Flag className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3 py-2 text-xs text-rose-200 font-semibold">
          {error}
        </div>
      )}

      {/* Active Turn & Dual Timers */}
      <section className="grid grid-cols-2 gap-2.5">
        <div
          className="rounded-2xl p-3 border"
          style={{
            borderColor: state.activeTeam === 1 ? state.settings.team1.color : 'rgba(255,255,255,0.1)',
            backgroundColor: state.activeTeam === 1 ? `${state.settings.team1.color}22` : '#0D1628',
          }}
        >
          <div className="text-xs font-bold text-slate-200 truncate">{state.settings.team1.name}</div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="font-timer text-2xl font-bold text-white tabular-nums">
              {formatTimerMs(displayTimers.t1)}
            </span>
            {state.activeTeam === 1 && <span className="text-[11px] font-bold text-amber-300">الدور الآن</span>}
          </div>
        </div>

        <div
          className="rounded-2xl p-3 border"
          style={{
            borderColor: state.activeTeam === 2 ? state.settings.team2.color : 'rgba(255,255,255,0.1)',
            backgroundColor: state.activeTeam === 2 ? `${state.settings.team2.color}22` : '#0D1628',
          }}
        >
          <div className="text-xs font-bold text-slate-200 truncate">{state.settings.team2.name}</div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="font-timer text-2xl font-bold text-white tabular-nums">
              {formatTimerMs(displayTimers.t2)}
            </span>
            {state.activeTeam === 2 && <span className="text-[11px] font-bold text-amber-300">الدور الآن</span>}
          </div>
        </div>
      </section>

      {/* Center Card: Answer & Question Thumbnail */}
      <main className="flex-1 flex flex-col justify-center">
        {(state.phase === 'PLAYING' || state.phase === 'QUESTION_LOADING') && q && (
          <div className="rounded-3xl bg-[#0D1628] border border-white/10 p-4 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-24 h-20 rounded-xl bg-[#070D19] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src={q.mediaUrl}
                  alt="مصغرة السؤال الحالي"
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain"
                />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold text-slate-400">
                  {q.categoryNameAr} · دور {activeTeamObj.name}
                </p>
                <p className="text-sm font-bold text-white leading-snug">{q.questionText}</p>
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/35 p-4 space-y-2">
              <p className="text-xs font-bold text-emerald-300">الإجابة الصحيحة</p>
              <p className="text-2xl font-black text-white leading-tight">{q.answer}</p>
              {q.acceptedAnswers.length > 0 && (
                <p className="text-xs text-slate-300 leading-relaxed">
                  يُقبل أيضاً: {q.acceptedAnswers.join(' · ')}
                </p>
              )}
              {q.refereeNote && (
                <p className="text-xs text-amber-200 font-semibold pt-1 border-t border-white/10">
                  ملاحظة: {q.refereeNote}
                </p>
              )}
            </div>

            {state.phase === 'QUESTION_LOADING' && (
              <p className="text-center text-xs font-bold text-cyan-300">
                جاري عرض الصورة على الشاشة... سيعمل المؤقت تلقائياً فور ظهورها
              </p>
            )}
          </div>
        )}

        {state.phase === 'WHEEL_SPINNING' && (
          <div className="rounded-3xl bg-[#0D1628] border border-white/10 p-6 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-amber-400 mx-auto" />
            <p className="font-extrabold text-white">العجلة تدور لاختيار تصنيف الجولة...</p>
            <p className="text-sm text-cyan-300 font-bold">{state.currentCategoryNameAr}</p>
          </div>
        )}

        {state.phase === 'READY' && (
          <div className="rounded-3xl bg-[#0D1628] border border-white/10 p-6 text-center space-y-4">
            <p className="text-xs font-bold text-cyan-400">
              الجولة {state.currentRound} من {state.settings.totalRounds}
            </p>
            <h2 className="text-2xl font-black text-white">{state.currentCategoryNameAr}</h2>
            <p className="text-sm text-slate-300">
              الفريق البادئ: <span className="font-bold text-white">{activeTeamObj.name}</span>
            </p>
          </div>
        )}

        {state.phase === 'PAUSED' && (
          <div className="rounded-3xl bg-[#0D1628] border border-amber-400/40 p-5 space-y-4 text-center">
            <h2 className="text-xl font-black text-amber-300">
              {state.pauseReason === 'CONNECTION_LOST'
                ? 'انقطع الاتصال — اللعبة متوقفة'
                : state.pauseReason === 'CATEGORY_EMPTY'
                  ? 'نفدت أسئلة هذا التصنيف'
                  : 'الجولة متوقفة مؤقتاً'}
            </h2>
            {state.pauseReason === 'CATEGORY_EMPTY' ? (
              <div className="space-y-2 text-right">
                <p className="text-xs text-slate-300">اختر تصنيفاً متاحاً لاستكمال الجولة:</p>
                <div className="grid grid-cols-1 gap-2 max-h-56 overflow-y-auto">
                  {state.availableCategoriesInMatch
                    .filter(c => c.remainingCount > 0)
                    .map(c => (
                      <button
                        key={c.id}
                        type="button"
                        disabled={pendingAction}
                        onClick={() => sendCommand('select_category', { categoryId: c.id })}
                        className="w-full rounded-xl bg-[#070D19] border border-white/15 hover:border-cyan-400 px-4 py-3 text-right flex items-center justify-between text-sm font-bold text-white cursor-pointer"
                      >
                        <span>{c.nameAr}</span>
                        <span className="text-xs text-cyan-300 tabular-nums">{c.remainingCount} متاح</span>
                      </button>
                    ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-300">
                {state.displayConnected ? 'الشاشة متصلة، يمكنك استئناف اللعب.' : 'بانتظار عودة اتصال الشاشة...'}
              </p>
            )}
          </div>
        )}

        {state.phase === 'ROUND_OVER' && (
          <div className="rounded-3xl bg-[#0D1628] border border-white/10 p-6 text-center space-y-3">
            <p className="text-xs font-bold text-cyan-400">انتهت الجولة {state.currentRound}</p>
            <h2 className="text-2xl font-black text-white">
              فاز بالجولة:{' '}
              {state.roundHistory[state.roundHistory.length - 1]?.winnerTeam === 1
                ? state.settings.team1.name
                : state.settings.team2.name}
            </h2>
            <p className="text-sm text-slate-300 tabular-nums">
              النتيجة: {state.roundsWon[1]} — {state.roundsWon[2]}
            </p>
          </div>
        )}

        {state.phase === 'MATCH_OVER' && (
          <div className="rounded-3xl bg-[#0D1628] border border-white/15 p-6 text-center space-y-3">
            <p className="text-xs font-bold text-amber-300">انتهت المباراة</p>
            <h2 className="text-2xl font-black text-white">
              {state.roundsWon[1] > state.roundsWon[2]
                ? `الفائز: ${state.settings.team1.name}`
                : state.roundsWon[2] > state.roundsWon[1]
                  ? `الفائز: ${state.settings.team2.name}`
                  : 'تعادل الفريقان'}
            </h2>
            <p className="text-sm text-slate-300 tabular-nums">
              الجولات: {state.roundsWon[1]} مقابل {state.roundsWon[2]}
            </p>
          </div>
        )}
      </main>

      {/* Bottom Thumb-Zone Controls */}
      <footer className="space-y-2.5">
        {state.phase === 'READY' && (
          <button
            type="button"
            disabled={pendingAction}
            onClick={() => sendCommand('start_round')}
            className="w-full h-16 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-xl font-black transition-transform cursor-pointer disabled:opacity-50"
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
              className="w-full h-20 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-2xl font-black flex items-center justify-center gap-3 transition-transform cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Check className="w-7 h-7" />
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
              className="w-full h-14 rounded-2xl bg-amber-500/20 border border-amber-400/50 hover:bg-amber-500/30 active:scale-[0.98] text-amber-200 text-lg font-extrabold flex items-center justify-center gap-2 transition-transform cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <SkipForward className="w-5 h-5" />
              <span>تخطي −{state.settings.skipPenaltySec} ثوانٍ</span>
            </button>
          </>
        )}

        {state.phase === 'PAUSED' && state.pauseReason !== 'CATEGORY_EMPTY' && (
          <button
            type="button"
            disabled={pendingAction || !state.displayConnected}
            onClick={() => sendCommand('toggle_pause')}
            className="w-full h-16 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xl font-black cursor-pointer disabled:opacity-45"
          >
            استئناف اللعب
          </button>
        )}

        {state.phase === 'ROUND_OVER' && (
          <button
            type="button"
            disabled={pendingAction}
            onClick={() => sendCommand('next_round')}
            className="w-full h-16 rounded-2xl bg-violet-600 hover:bg-violet-500 text-white text-xl font-black cursor-pointer disabled:opacity-50"
          >
            بدء الجولة التالية
          </button>
        )}

        {state.phase === 'MATCH_OVER' && (
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              disabled={pendingAction}
              onClick={() => sendCommand('play_again')}
              className="w-full h-14 rounded-2xl bg-violet-600 hover:bg-violet-500 text-white text-lg font-black flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>إعادة اللعب بنفس الإعدادات</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="w-full h-12 rounded-xl bg-white/5 text-slate-300 text-sm font-bold cursor-pointer"
            >
              العودة للرئيسية
            </button>
          </div>
        )}
      </footer>

      {/* End Match Confirmation Modal */}
      {confirmEndOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#0D1628] border border-white/15 p-6 space-y-5 text-center">
            <h3 className="text-xl font-black text-white">تأكيد إنهاء المباراة</h3>
            <p className="text-sm text-slate-300">
              هل تريد إنهاء المباراة الحالية والانتقال إلى شاشة النتيجة النهائية؟
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmEndOpen(false)}
                className="h-12 rounded-xl bg-white/10 text-white font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmEndOpen(false);
                  sendCommand('end_match');
                }}
                className="h-12 rounded-xl bg-rose-600 text-white font-bold cursor-pointer"
              >
                إنهاء الآن
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
