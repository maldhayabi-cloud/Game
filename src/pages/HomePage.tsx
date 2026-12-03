import React, { useEffect, useState } from 'react';
import { Monitor, Smartphone, Timer, ShieldCheck, BookOpen, Image as ImageIcon } from 'lucide-react';
import type { CategoryInfo } from '../../shared/types';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/categories')
      .then(r => r.json())
      .then(d => setCategories(d.categories || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const totalApproved = categories.reduce((sum, c) => sum + c.approvedCount, 0);
  const playableCats = categories.filter(c => c.approvedCount > 0).length;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-16">
      {/* Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-sm font-bold text-cyan-400">
            لعبة تحدي الصور الجماعية المباشرة
          </p>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-white leading-[1.15] text-balance">
            تحدَّ فريقك بالصور تحت ضغط الثواني
          </h1>
          <p className="text-lg text-slate-300 leading-relaxed max-w-2xl">
            شاشة واحدة تعرض الصور الحقيقية أمام الفريقين، وجوال الحكم يدير الإجابات والوقت لحظياً. كل ثانية تحسب، ومن ينفد وقته أولاً يخسر الجولة.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/setup')}
              className="px-7 py-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-base font-extrabold transition-colors cursor-pointer whitespace-nowrap"
            >
              ابدأ التحدي
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/how-to-play')}
              className="px-6 py-3.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-100 text-base font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              طريقة اللعب
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/trial')}
              className="px-5 py-3.5 rounded-xl text-cyan-300 hover:text-cyan-200 hover:bg-cyan-500/10 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              تجربة على جهاز واحد
            </button>
          </div>

          <div className="pt-4 flex flex-wrap items-center gap-6 text-sm text-slate-400 border-t border-white/10">
            <span className="tabular-nums">
              {loading ? 'جاري فحص المكتبة...' : `${totalApproved} صورة وسؤالاً موثقاً`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{playableCats} تصنيفات جاهزة للعب</span>
            <span aria-hidden="true">·</span>
            <span>مزامنة فورية عبر QR</span>
          </div>
        </div>

        {/* Live Match Preview Card (Structural Illustration) */}
        <div className="lg:col-span-5">
          <div className="rounded-3xl bg-[#0D1628] border border-white/10 p-6 space-y-5 shadow-2xl">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-violet-500/15 border border-violet-400/50 p-4 text-center">
                <p className="text-xs font-bold text-violet-300 mb-1">دوركم · الصقور</p>
                <p className="font-timer text-4xl font-bold text-white tabular-nums">37</p>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-center opacity-80">
                <p className="text-xs font-bold text-cyan-300 mb-1">بانتظار · النمور</p>
                <p className="font-timer text-4xl font-bold text-slate-300 tabular-nums">45</p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#070D19] border border-white/10 p-4 text-center space-y-3">
              <p className="text-base font-bold text-white">ما اسم هذا المعلم؟</p>
              <div className="h-44 rounded-xl bg-[#0B1324] flex items-center justify-center overflow-hidden">
                <img
                  src="/assets/questions/q_landmarks_08.jpg"
                  alt="مثال لصورة معلم حقيقي"
                  className="max-h-full max-w-full object-contain rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400 px-1">
              <span>الجولة 1 من 3 · معالم ومدن</span>
              <span>الحكم متصل</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Core Steps */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-2xl bg-[#0D1628] border border-white/10 p-6 space-y-3">
          <Monitor className="w-6 h-6 text-violet-400" />
          <h2 className="text-lg font-extrabold text-white">1. الشاشة المشتركة</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            افتح اللعبة على التلفزيون أو اللابتوب، واختر التصنيفات وزمن البداية (45 ثانية افتراضياً) وأسماء الفريقين.
          </p>
        </div>

        <div className="rounded-2xl bg-[#0D1628] border border-white/10 p-6 space-y-3">
          <Smartphone className="w-6 h-6 text-cyan-400" />
          <h2 className="text-lg font-extrabold text-white">2. ربط جوال الحكم بـ QR</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            يمسح الحكم رمز الاستجابة السريعة بجواله وتتم الموافقة من الشاشة. الإجابات تظهر على جوال الحكم فقط.
          </p>
        </div>

        <div className="rounded-2xl bg-[#0D1628] border border-white/10 p-6 space-y-3">
          <Timer className="w-6 h-6 text-amber-400" />
          <h2 className="text-lg font-extrabold text-white">3. إجابة وتبادل الأدوار</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            الإجابة الصحيحة توقف مؤقت الفريق وتنقل الدور فوراً. التخطي يخصم 3 ثوانٍ مع بقاء الدور. الصفر يعني خسارة الجولة.
          </p>
        </div>
      </section>

      {/* Category Snapshot */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black text-white">التصنيفات المتاحة</h2>
            <p className="text-sm text-slate-400 mt-1">
              جميع الأسئلة تعتمد على صور فوتوغرافية حقيقية أو ملفات SVG أصلية موثقة المصدر.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/sources')}
            className="inline-flex items-center gap-2 text-sm font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>استعراض مصادر الصور والتراخيص</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {categories.map(cat => (
            <div
              key={cat.id}
              className="rounded-2xl bg-[#0D1628] border border-white/10 p-4 flex flex-col justify-between gap-2"
            >
              <h3 className="text-sm font-bold text-white leading-snug">{cat.nameAr}</h3>
              <p className="text-xs text-slate-400 tabular-nums">
                {cat.approvedCount} سؤال جاهز
                {cat.needsImageCount > 0 ? ` · ${cat.needsImageCount} بانتظار صورة` : ''}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer Links */}
      <footer className="pt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
        <span>شوفها واعرفها — لعبة جماعية عربية للصور والتحدي</span>
        <div className="flex items-center gap-6">
          <button type="button" onClick={() => onNavigate('/sources')} className="hover:text-white inline-flex items-center gap-1.5 cursor-pointer">
            <ImageIcon className="w-3.5 h-3.5" />
            <span>مصادر الصور</span>
          </button>
          <button type="button" onClick={() => onNavigate('/admin')} className="hover:text-white inline-flex items-center gap-1.5 cursor-pointer">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>لوحة الإدارة</span>
          </button>
        </div>
      </footer>
    </main>
  );
};
