import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { CategoryInfo, SourceCreditItem } from '../../shared/types';

export const SourcesPage: React.FC = () => {
  const [sources, setSources] = useState<SourceCreditItem[]>([]);
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch('/api/sources').then(r => r.json()),
      fetch('/api/categories').then(r => r.json()),
    ])
      .then(([sData, cData]) => {
        setSources(sData.sources || []);
        setCategories(cData.categories || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = selectedCat === 'all' ? sources : sources.filter(s => s.categoryId === selectedCat);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-black text-white">مصادر الصور والحقوق</h1>
        <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
          تُوثّق هذه الصفحة جميع الصور الفوتوغرافية الحقيقية وملفات الأعلام والشعارات المستخدمة في بنك الأسئلة، مع اسم المؤلف والترخيص والرابط المرجعي لكل ملف تم التحقق منه وتنزيله محلياً.
        </p>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedCat('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            selectedCat === 'all'
              ? 'bg-violet-600 text-white'
              : 'bg-[#0D1628] border border-white/10 text-slate-300 hover:text-white'
          }`}
        >
          الكل ({sources.length})
        </button>
        {categories.map(c => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedCat(c.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              selectedCat === c.id
                ? 'bg-violet-600 text-white'
                : 'bg-[#0D1628] border border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            {c.nameAr} ({c.approvedCount})
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-400">جاري تحميل قائمة المصادر...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(item => (
            <article
              key={item.id}
              className="rounded-2xl bg-[#0D1628] border border-white/10 p-4 flex gap-4 items-start"
            >
              <div className="w-24 h-20 rounded-xl bg-[#070D19] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src={item.imagePath}
                  alt={item.sourceTitle}
                  loading="lazy"
                  className="max-w-full max-h-full object-contain"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                <p className="font-extrabold text-white truncate">{item.sourceTitle}</p>
                <p className="text-cyan-300 font-semibold">{item.categoryNameAr}</p>
                <p className="text-slate-300 truncate">المؤلف/المصدر: {item.author}</p>
                <p className="text-slate-400 truncate">الترخيص: {item.license}</p>
                {item.sourceUrl && (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-violet-300 hover:text-violet-200 font-bold pt-1"
                  >
                    <span>عرض المصدر الأصلي</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
};
