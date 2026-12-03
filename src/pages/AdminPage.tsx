import React, { useCallback, useEffect, useState } from 'react';
import { Upload, Plus, Trash2, CheckCircle2, AlertCircle, Lock, LogOut } from 'lucide-react';
import type { Difficulty, QuestionRecord } from '../../shared/types';
import { difficultyLabelAr } from '../lib/format';

export const AdminPage: React.FC = () => {
  const [authStatus, setAuthStatus] = useState<'loading' | 'env' | 'claimed' | 'unclaimed'>('loading');
  const [token, setToken] = useState<string>('');
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [categories, setCategories] = useState<Array<{ id: string; nameAr: string }>>([]);
  const [questions, setQuestions] = useState<QuestionRecord[]>([]);
  const [filterStatus, setFilterStatus] = useState<'all' | 'needs_image' | 'approved'>('needs_image');
  const [filterCat, setFilterCat] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add new question form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newQ, setNewQ] = useState({
    categoryId: 'footballers',
    difficulty: 'medium' as Difficulty,
    questionText: '',
    answer: '',
    acceptedAnswers: '',
    refereeNote: '',
    sourceTitle: '',
    sourceUrl: '',
    author: '',
    license: '',
    imagePath: '',
  });

  useEffect(() => {
    fetch('/api/admin/status')
      .then(r => r.json())
      .then(d => setAuthStatus(d.mode || 'unclaimed'))
      .catch(() => setAuthStatus('unclaimed'));
  }, []);

  const fetchQuestions = useCallback(async (authToken: string) => {
    const res = await fetch('/api/admin/questions', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.status === 401) {
      setToken('');
      return;
    }
    const data = await res.json();
    setCategories(data.categories || []);
    setQuestions(data.questions || []);
  }, []);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch('/api/admin/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || 'تعذر تعيين الرمز.');
      return;
    }
    setToken(data.token);
    setPasscode('');
    setAuthStatus('claimed');
    await fetchQuestions(data.token);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || 'رمز الإدارة غير صحيح.');
      return;
    }
    setToken(data.token);
    setPasscode('');
    await fetchQuestions(data.token);
  };

  const handleUploadImage = async (questionId: string | 'new', file: File) => {
    setBusyId(questionId);
    setFeedback(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ dataUrl: reader.result, questionId }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback(data.error || 'فشل رفع الصورة.');
          setBusyId(null);
          return;
        }
        if (questionId === 'new') {
          setNewQ(prev => ({ ...prev, imagePath: data.imagePath }));
          setFeedback('تم رفع الصورة للسؤال الجديد.');
        } else {
          await fetch(`/api/admin/questions/${questionId}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ imagePath: data.imagePath, reviewStatus: 'approved' }),
          });
          await fetchQuestions(token);
          setFeedback('تم رفع الصورة واعتماد السؤال للعب.');
        }
      } catch {
        setFeedback('حدث خطأ أثناء رفع الصورة.');
      } finally {
        setBusyId(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePatchQuestion = async (id: string, patch: Partial<QuestionRecord>) => {
    setBusyId(id);
    await fetch(`/api/admin/questions/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(patch),
    });
    await fetchQuestions(token);
    setBusyId(null);
  };

  const handleDeleteQuestion = async (id: string) => {
    setBusyId(id);
    await fetch(`/api/admin/questions/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await fetchQuestions(token);
    setBusyId(null);
  };

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('new');
    const res = await fetch('/api/admin/questions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...newQ,
        acceptedAnswers: newQ.acceptedAnswers
          .split('،')
          .map(s => s.trim())
          .filter(Boolean),
        attributionRequired: Boolean(newQ.author),
        reviewStatus: newQ.imagePath ? 'approved' : 'needs_image',
      }),
    });
    if (res.ok) {
      setShowAddForm(false);
      setNewQ({
        categoryId: 'footballers',
        difficulty: 'medium',
        questionText: '',
        answer: '',
        acceptedAnswers: '',
        refereeNote: '',
        sourceTitle: '',
        sourceUrl: '',
        author: '',
        license: '',
        imagePath: '',
      });
      await fetchQuestions(token);
      setFeedback('تمت إضافة السؤال بنجاح.');
    }
    setBusyId(null);
  };

  if (!token) {
    return (
      <main className="max-w-md mx-auto px-4 py-16">
        <div className="rounded-3xl bg-[#0D1628] border border-white/10 p-6 sm:p-8 space-y-6">
          <div className="space-y-2 text-center">
            <Lock className="w-8 h-8 text-violet-400 mx-auto" />
            <h1 className="text-2xl font-black text-white">
              {authStatus === 'unclaimed' ? 'إعداد رمز لوحة الإدارة' : 'دخول لوحة الإدارة'}
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              {authStatus === 'unclaimed'
                ? 'لم يتم تعيين رمز مرور للإدارة بعد. عيّن رمز مرور مبدئياً (6 أحرف على الأقل) لحماية تعديل الأسئلة والصور.'
                : 'أدخل رمز الإدارة لمراجعة الأسئلة التي تحتاج إلى صور أو إضافة أسئلة جديدة.'}
            </p>
          </div>

          {authError && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 p-3 text-xs text-rose-200 font-bold">
              {authError}
            </div>
          )}

          <form onSubmit={authStatus === 'unclaimed' ? handleBootstrap : handleLogin} className="space-y-4">
            <input
              type="password"
              value={passcode}
              onChange={e => setPasscode(e.target.value)}
              placeholder={authStatus === 'unclaimed' ? 'أدخل رمزاً جديداً (6 أحرف+)' : 'رمز الإدارة'}
              className="w-full rounded-xl bg-[#070D19] border border-white/15 px-4 py-3 text-white font-bold focus:outline-none focus:border-violet-400"
            />
            <button
              type="submit"
              disabled={authStatus === 'loading'}
              className="w-full h-12 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-extrabold cursor-pointer"
            >
              {authStatus === 'unclaimed' ? 'حفظ الرمز والدخول' : 'تسجيل الدخول'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const approvedCount = questions.filter(q => q.reviewStatus === 'approved').length;
  const needsImageCount = questions.filter(q => q.reviewStatus === 'needs_image').length;

  const filtered = questions.filter(q => {
    if (filterStatus !== 'all' && q.reviewStatus !== filterStatus) return false;
    if (filterCat !== 'all' && q.categoryId !== filterCat) return false;
    return true;
  });

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-white">لوحة إدارة الأسئلة والصور</h1>
          <p className="text-sm text-slate-400 mt-1 tabular-nums">
            المعتمد للعب: {approvedCount} · يحتاج إلى صورة: {needsImageCount} · الإجمالي: {questions.length}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAddForm(v => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة سؤال جديد</span>
          </button>
          <button
            type="button"
            onClick={() => setToken('')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-bold cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>خروج</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-3 text-sm text-emerald-200 font-bold">
          {feedback}
        </div>
      )}

      {showAddForm && (
        <form onSubmit={handleCreateQuestion} className="rounded-3xl bg-[#0D1628] border border-white/15 p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-white">إضافة سؤال موثق جديد</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <select
              value={newQ.categoryId}
              onChange={e => setNewQ({ ...newQ, categoryId: e.target.value })}
              className="rounded-xl bg-[#070D19] border border-white/15 px-3 py-2.5 text-white text-sm"
            >
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.nameAr}</option>
              ))}
            </select>
            <select
              value={newQ.difficulty}
              onChange={e => setNewQ({ ...newQ, difficulty: e.target.value as Difficulty })}
              className="rounded-xl bg-[#070D19] border border-white/15 px-3 py-2.5 text-white text-sm"
            >
              <option value="easy">سهل</option>
              <option value="medium">متوسط</option>
              <option value="hard">صعب</option>
            </select>
            <input
              type="text"
              required
              placeholder="نص السؤال (مثال: من هذا اللاعب؟)"
              value={newQ.questionText}
              onChange={e => setNewQ({ ...newQ, questionText: e.target.value })}
              className="rounded-xl bg-[#070D19] border border-white/15 px-3 py-2.5 text-white text-sm"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              required
              placeholder="الإجابة الأساسية"
              value={newQ.answer}
              onChange={e => setNewQ({ ...newQ, answer: e.target.value })}
              className="rounded-xl bg-[#070D19] border border-white/15 px-3 py-2.5 text-white text-sm"
            />
            <input
              type="text"
              placeholder="إجابات بديلة (افصل بفاصلة عربية ،)"
              value={newQ.acceptedAnswers}
              onChange={e => setNewQ({ ...newQ, acceptedAnswers: e.target.value })}
              className="rounded-xl bg-[#070D19] border border-white/15 px-3 py-2.5 text-white text-sm"
            />
            <input
              type="text"
              placeholder="ملاحظة للحكم (اختياري)"
              value={newQ.refereeNote}
              onChange={e => setNewQ({ ...newQ, refereeNote: e.target.value })}
              className="rounded-xl bg-[#070D19] border border-white/15 px-3 py-2.5 text-white text-sm"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              placeholder="اسم المؤلف / المصدر"
              value={newQ.author}
              onChange={e => setNewQ({ ...newQ, author: e.target.value })}
              className="rounded-xl bg-[#070D19] border border-white/15 px-3 py-2.5 text-white text-sm"
            />
            <input
              type="text"
              placeholder="الترخيص (مثال: CC BY-SA 4.0)"
              value={newQ.license}
              onChange={e => setNewQ({ ...newQ, license: e.target.value })}
              className="rounded-xl bg-[#070D19] border border-white/15 px-3 py-2.5 text-white text-sm"
            />
            <label className="rounded-xl bg-[#070D19] border border-dashed border-cyan-400/50 px-4 py-2.5 text-xs font-bold text-cyan-300 flex items-center justify-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>{newQ.imagePath ? 'تم رفع الصورة' : 'رفع صورة حقيقية أو SVG'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadImage('new', f);
                }}
              />
            </label>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-xl bg-white/5 text-slate-300 text-sm font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={busyId === 'new'}
              className="px-6 py-2 rounded-xl bg-emerald-600 text-white text-sm font-extrabold cursor-pointer"
            >
              حفظ السؤال
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          {([
            { id: 'needs_image', label: `تحتاج إلى صور (${needsImageCount})` },
            { id: 'approved', label: `معتمدة للعب (${approvedCount})` },
            { id: 'all', label: `الكل (${questions.length})` },
          ] as const).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                filterStatus === tab.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-[#0D1628] border border-white/10 text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={filterCat}
          onChange={e => setFilterCat(e.target.value)}
          className="rounded-xl bg-[#0D1628] border border-white/10 px-4 py-2 text-xs font-bold text-white"
        >
          <option value="all">كل التصنيفات</option>
          {categories.map(c => (
            <option key={c.id} value={c.id}>{c.nameAr}</option>
          ))}
        </select>
      </div>

      {/* Question List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map(q => (
          <div
            key={q.id}
            className="rounded-2xl bg-[#0D1628] border border-white/10 p-4 flex gap-4 items-start"
          >
            <div className="w-28 h-24 rounded-xl bg-[#070D19] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
              {q.imagePath ? (
                <img src={q.imagePath} alt={q.answer} className="max-w-full max-h-full object-contain" />
              ) : (
                <span className="text-[11px] text-amber-300 font-bold text-center px-2">بانتظار صورة</span>
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-white text-sm truncate">{q.answer}</span>
                {q.reviewStatus === 'approved' ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-bold shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    معتمد
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-bold shrink-0">
                    <AlertCircle className="w-3.5 h-3.5" />
                    يحتاج صورة
                  </span>
                )}
              </div>

              <p className="text-slate-300">{q.questionText} · {difficultyLabelAr(q.difficulty)}</p>
              {q.acceptedAnswers.length > 0 && (
                <p className="text-slate-400 truncate">البدائل: {q.acceptedAnswers.join('، ')}</p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{busyId === q.id ? 'جاري الرفع...' : q.imagePath ? 'تبديل الصورة' : 'رفع صورة'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadImage(q.id, f);
                    }}
                  />
                </label>

                {q.imagePath && q.reviewStatus !== 'approved' && (
                  <button
                    type="button"
                    onClick={() => handlePatchQuestion(q.id, { reviewStatus: 'approved' })}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                  >
                    اعتماد
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleDeleteQuestion(q.id)}
                  className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                  aria-label="حذف السؤال"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
};
