import React, { useEffect, useState } from 'react';
import { Check, Volume2, VolumeX, Sparkles, Monitor, Smartphone } from 'lucide-react';
import type { CategoryInfo, Difficulty, MatchSettings } from '../../shared/types';
import { soundEngine } from '../lib/sound';

interface SetupPageProps {
  onNavigate: (path: string) => void;
}

const TEAM_COLORS = [
  { name: 'بنفسجي', hex: '#8B5CF6' },
  { name: 'فيروزي', hex: '#06B6D4' },
  { name: 'أزرق', hex: '#3B82F6' },
  { name: 'زمردي', hex: '#10B981' },
  { name: 'كهرماني', hex: '#F59E0B' },
  { name: 'وردي', hex: '#F43F5E' },
];

export const SetupPage: React.FC<SetupPageProps> = ({ onNavigate }) => {
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [team1Name, setTeam1Name] = useState('الصقور');
  const [team1Color, setTeam1Color] = useState('#8B5CF6');
  const [team2Name, setTeam2Name] = useState('النمور');
  const [team2Color, setTeam2Color] = useState('#06B6D4');
  const [initialTimeSec, setInitialTimeSec] = useState<30 | 45 | 60 | 90>(45);
  const [skipPenaltySec, setSkipPenaltySec] = useState<number>(3);
  const [totalRounds, setTotalRounds] = useState<1 | 3 | 5>(3);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
  );

  useEffect(() => {
    fetch('/api/categories')
      .then(r => r.json())
      .then(d => {
        const list = (d.categories || []) as CategoryInfo[];
        setCategories(list);
        const playable = list.filter(c => c.approvedCount > 0).map(c => c.id);
        setSelectedCategories(playable.slice(0, 4));
      })
      .catch(() => setError('تعذر تحميل التصنيفات من الخادم.'))
      .finally(() => setLoading(false));
  }, []);

  const toggleCategory = (id: string, playable: boolean) => {
    if (!playable) return;
    setSelectedCategories(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  };

  const selectAllPlayable = () => {
    setSelectedCategories(categories.filter(c => c.approvedCount > 0).map(c => c.id));
  };

  const handleLaunch = async (mode: 'live' | 'trial') => {
    soundEngine.unlock();
    if (selectedCategories.length === 0) {
      setError('يرجى اختيار تصنيف واحد على الأقل.');
      return;
    }
    setSubmitting(true);
    setError(null);

    const settings: MatchSettings = {
      team1: { id: 1, name: team1Name.trim() || 'الفريق الأول', color: team1Color },
      team2: { id: 2, name: team2Name.trim() || 'الفريق الثاني', color: team2Color },
      initialTimeSec,
      skipPenaltySec,
      totalRounds,
      difficulty,
      selectedCategories,
      soundEnabled,
      reducedMotion,
    };

    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings, mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر إنشاء الغرفة.');
        setSubmitting(false);
        return;
      }

      sessionStorage.setItem(`shoofha_host_${data.roomCode}`, data.hostSecret);
      if (data.pairToken) {
        sessionStorage.setItem(`shoofha_pair_${data.roomCode}`, data.pairToken);
      }
      if (data.refereeToken) {
        sessionStorage.setItem(`shoofha_trial_token_${data.roomCode}`, data.refereeToken);
      }

      if (mode === 'trial') {
        onNavigate(`/trial/${data.roomCode}`);
      } else {
        onNavigate(`/display/${data.roomCode}`);
      }
    } catch {
      setError('حدث خطأ في الاتصال بالخادم.');
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-8 py-10 space-y-10">
      <div className="space-y-2">
        <h1 className="text-3xl font-black text-white">إعداد المباراة</h1>
        <p className="text-slate-400 text-sm">
          اختر التصنيفات، وحدد أسماء الفريقين وألوانهما، ثم أنشئ غرفة الشاشة الرئيسية أو جرّب على جهاز واحد.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-4 py-3 text-sm text-rose-200 font-semibold">
          {error}
        </div>
      )}

      {/* Section 1: Categories */}
      <section className="rounded-3xl bg-[#0D1628] border border-white/10 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-white">1. اختيار التصنيفات</h2>
            <p className="text-xs text-slate-400 mt-1">
              عند اختيار أكثر من تصنيف، تدور عجلة اختيار عشوائية قبل كل جولة لاختيار تصنيف الجولة.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={selectAllPlayable}
              className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
            >
              تحديد الكل ({categories.filter(c => c.approvedCount > 0).length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedCategories([])}
              className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-400 cursor-pointer"
            >
              مسح التحديد
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-slate-400 text-sm">جاري تحميل التصنيفات...</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {categories.map(cat => {
              const playable = cat.approvedCount > 0;
              const isSelected = selectedCategories.includes(cat.id);
              const diffCount = cat.difficultyCounts[difficulty];
              return (
                <button
                  key={cat.id}
                  type="button"
                  disabled={!playable}
                  onClick={() => toggleCategory(cat.id, playable)}
                  className={`text-right rounded-2xl p-4 border transition-all flex items-start justify-between gap-3 ${
                    !playable
                      ? 'opacity-45 cursor-not-allowed bg-white/[0.02] border-white/5'
                      : isSelected
                        ? 'bg-violet-500/15 border-violet-400 cursor-pointer'
                        : 'bg-[#070D19]/60 border-white/10 hover:border-white/25 cursor-pointer'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="font-bold text-white text-sm sm:text-base">{cat.nameAr}</div>
                    <div className="text-xs text-slate-400 tabular-nums">
                      {playable ? `${cat.approvedCount} متاح (${diffCount} بالمستوى المختار)` : 'لا توجد صور معتمدة بعد'}
                    </div>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border ${
                      isSelected
                        ? 'bg-violet-600 border-violet-400 text-white'
                        : 'border-white/20 bg-white/5 text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Teams & Match Rules */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Teams */}
        <div className="rounded-3xl bg-[#0D1628] border border-white/10 p-6 space-y-6">
          <h2 className="text-xl font-extrabold text-white">2. الفريقان والألوان</h2>

          <div className="space-y-3">
            <label className="block text-sm font-bold text-slate-200" htmlFor="team1-name">
              اسم الفريق الأول
            </label>
            <input
              id="team1-name"
              type="text"
              maxLength={28}
              value={team1Name}
              onChange={e => setTeam1Name(e.target.value)}
              className="w-full rounded-xl bg-[#070D19] border border-white/15 px-4 py-3 text-white font-bold focus:outline-none focus:border-violet-400"
            />
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {TEAM_COLORS.map(c => (
                <button
                  key={`t1-${c.hex}`}
                  type="button"
                  onClick={() => setTeam1Color(c.hex)}
                  aria-label={`لون الفريق الأول: ${c.name}`}
                  className={`w-9 h-9 rounded-xl transition-transform cursor-pointer flex items-center justify-center ${
                    team1Color === c.hex ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                >
                  {team1Color === c.hex && <Check className="w-4 h-4 text-white" />}
                </button>
              ))}
            </div>
          </div>

          <div className="h-px bg-white/10" />

          <div className="space-y-3">
            <label className="block text-sm font-bold text-slate-200" htmlFor="team2-name">
              اسم الفريق الثاني
            </label>
            <input
              id="team2-name"
              type="text"
              maxLength={28}
              value={team2Name}
              onChange={e => setTeam2Name(e.target.value)}
              className="w-full rounded-xl bg-[#070D19] border border-white/15 px-4 py-3 text-white font-bold focus:outline-none focus:border-cyan-400"
            />
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {TEAM_COLORS.map(c => (
                <button
                  key={`t2-${c.hex}`}
                  type="button"
                  onClick={() => setTeam2Color(c.hex)}
                  aria-label={`لون الفريق الثاني: ${c.name}`}
                  className={`w-9 h-9 rounded-xl transition-transform cursor-pointer flex items-center justify-center ${
                    team2Color === c.hex ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                >
                  {team2Color === c.hex && <Check className="w-4 h-4 text-white" />}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Time & Rules */}
        <div className="rounded-3xl bg-[#0D1628] border border-white/10 p-6 space-y-6">
          <h2 className="text-xl font-extrabold text-white">3. الوقت والجولات والصعوبة</h2>

          {/* Start Time */}
          <div className="space-y-2">
            <span className="block text-sm font-bold text-slate-200">وقت البداية لكل فريق</span>
            <div className="grid grid-cols-4 gap-2">
              {([30, 45, 60, 90] as const).map(sec => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setInitialTimeSec(sec)}
                  className={`py-2.5 rounded-xl font-bold text-sm tabular-nums border transition-colors cursor-pointer ${
                    initialTimeSec === sec
                      ? 'bg-violet-600 border-violet-400 text-white'
                      : 'bg-[#070D19] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {sec} ثانية
                </button>
              ))}
            </div>
          </div>

          {/* Rounds & Skip Penalty */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <span className="block text-sm font-bold text-slate-200">عدد الجولات</span>
              <div className="grid grid-cols-3 gap-2">
                {([1, 3, 5] as const).map(r => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setTotalRounds(r)}
                    className={`py-2.5 rounded-xl font-bold text-sm tabular-nums border transition-colors cursor-pointer ${
                      totalRounds === r
                        ? 'bg-cyan-600 border-cyan-400 text-white'
                        : 'bg-[#070D19] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="skip-penalty" className="block text-sm font-bold text-slate-200">
                عقوبة التخطي (ثوانٍ)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="skip-penalty"
                  type="number"
                  min={0}
                  max={15}
                  value={skipPenaltySec}
                  onChange={e => setSkipPenaltySec(Math.max(0, Math.min(15, Number(e.target.value) || 0)))}
                  className="w-full rounded-xl bg-[#070D19] border border-white/15 px-4 py-2.5 text-white font-bold tabular-nums focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
          </div>

          {/* Difficulty */}
          <div className="space-y-2">
            <span className="block text-sm font-bold text-slate-200">مستوى الصعوبة</span>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'easy', label: 'سهل' },
                { id: 'medium', label: 'متوسط' },
                { id: 'hard', label: 'صعب' },
              ] as const).map(d => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className={`py-2.5 rounded-xl font-bold text-sm border transition-colors cursor-pointer ${
                    difficulty === d.id
                      ? 'bg-violet-600 border-violet-400 text-white'
                      : 'bg-[#070D19] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sound & Reduced Motion */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setSoundEnabled(v => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-bold cursor-pointer ${
                soundEnabled
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                  : 'bg-white/5 border-white/10 text-slate-400'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>{soundEnabled ? 'الصوت مفعّل' : 'الصوت مكتوم'}</span>
            </button>

            <button
              type="button"
              onClick={() => setReducedMotion(v => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-bold cursor-pointer ${
                reducedMotion
                  ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                  : 'bg-white/5 border-white/10 text-slate-400'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{reducedMotion ? 'تقليل الحركة مفعّل' : 'حركة قياسية'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Launch Buttons */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#0D1628] border border-white/10 p-6">
        <div className="space-y-1">
          <p className="font-extrabold text-white">جاهز للبدء؟</p>
          <p className="text-xs text-slate-400">
            في الوضع الرسمي تفتح الشاشة هنا، ثم يمسح الحكم رمز QR من جواله دون ظهور الإجابات على الشاشة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={submitting || selectedCategories.length === 0}
            onClick={() => handleLaunch('trial')}
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 font-bold text-sm transition-colors cursor-pointer disabled:opacity-50"
          >
            <Smartphone className="w-4 h-4" />
            <span>تجربة على جهاز واحد</span>
          </button>

          <button
            type="button"
            disabled={submitting || selectedCategories.length === 0}
            onClick={() => handleLaunch('live')}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-extrabold text-base transition-colors cursor-pointer disabled:opacity-50"
          >
            <Monitor className="w-5 h-5" />
            <span>{submitting ? 'جاري تجهيز الغرفة...' : 'إنشاء غرفة اللعب'}</span>
          </button>
        </div>
      </section>
    </main>
  );
};
