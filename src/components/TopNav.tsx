import React from 'react';

interface TopNavProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export const TopNav: React.FC<TopNavProps> = ({ currentPath, onNavigate }) => {
  const linkClass = (path: string) =>
    `whitespace-nowrap shrink-0 text-sm font-semibold transition-colors cursor-pointer ${
      currentPath === path
        ? 'text-white underline decoration-violet-400 decoration-2 underline-offset-8'
        : 'text-slate-300 hover:text-white'
    }`;

  return (
    <header className="w-full border-b border-white/10 bg-[#070D19]/90 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="text-xl font-black tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          شوفها واعرفها
        </button>

        <nav className="hidden md:flex items-center gap-6">
          <button type="button" onClick={() => onNavigate('/how-to-play')} className={linkClass('/how-to-play')}>
            طريقة اللعب
          </button>
          <button type="button" onClick={() => onNavigate('/trial')} className={linkClass('/trial')}>
            تجربة على جهاز واحد
          </button>
          <button type="button" onClick={() => onNavigate('/sources')} className={linkClass('/sources')}>
            مصادر الصور
          </button>
          <button type="button" onClick={() => onNavigate('/admin')} className={linkClass('/admin')}>
            لوحة الإدارة
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('/setup')}
            className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            ابدأ التحدي
          </button>
        </div>
      </div>
    </header>
  );
};
