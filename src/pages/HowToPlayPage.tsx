import React from 'react';
import { Check, SkipForward, Clock, Shield, Smartphone, RotateCw } from 'lucide-react';

interface HowToPlayPageProps {
  onNavigate: (path: string) => void;
}

export const HowToPlayPage: React.FC<HowToPlayPageProps> = ({ onNavigate }) => {
  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-8 py-12 space-y-10">
      <div className="space-y-3">
        <h1 className="text-3xl sm:text-4xl font-black text-white">طريقة اللعب</h1>
        <p className="text-slate-300 text-base leading-relaxed max-w-2xl">
          تعتمد «شوفها واعرفها» على سرعة البديهة وحسن إدارة الوقت بين فريقين يجلسان أمام شاشة واحدة بينما يدير الحكم المواجهة من جواله.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-[#0D1628] border border-white/10 p-6 space-y-3">
          <Clock className="w-6 h-6 text-violet-400" />
          <h2 className="text-lg font-extrabold text-white">رصيد الوقت المستقل</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            يبدأ كل فريق برصيد 45 ثانية (أو المدة المختارة). يعمل مؤقت الفريق صاحب الدور فقط، بينما يتجمد رصيد الفريق الآخر تماماً حتى ينتقل الدور إليه.
          </p>
        </div>

        <div className="rounded-2xl bg-[#0D1628] border border-white/10 p-6 space-y-3">
          <Check className="w-6 h-6 text-emerald-400" />
          <h2 className="text-lg font-extrabold text-white">عند الإجابة الصحيحة</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            يجيب اللاعبون شفهياً دون خيارات متعددة. إذا كانت الإجابة صحيحة، يضغط الحكم «صحيح» فيتوقف مؤقت الفريق فوراً، وتظهر صورة جديدة، وينتقل الدور إلى الفريق المنافس.
          </p>
        </div>

        <div className="rounded-2xl bg-[#0D1628] border border-white/10 p-6 space-y-3">
          <SkipForward className="w-6 h-6 text-amber-400" />
          <h2 className="text-lg font-extrabold text-white">الإجابة الخاطئة والتخطي</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            الإجابة الخاطئة لا توقف المؤقت ويمكن للفريق مواصلة المحاولة. وإذا طلب التخطي، يضغط الحكم «تخطي −3 ثوانٍ» فتُخصم العقوبة وتظهر صورة جديدة مع بقاء الدور مع الفريق نفسه.
          </p>
        </div>

        <div className="rounded-2xl bg-[#0D1628] border border-white/10 p-6 space-y-3">
          <RotateCw className="w-6 h-6 text-cyan-400" />
          <h2 className="text-lg font-extrabold text-white">حسم الجولة والمباراة</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            بمجرد وصول وقت أي فريق إلى الصفر تنتهي الجولة فوراً ويفوز الفريق الآخر. يفوز بالمباراة الفريق الذي يحصد أغلبية الجولات (1 أو 3 أو 5)، مع تبديل الفريق البادئ في كل جولة.
          </p>
        </div>

        <div className="rounded-2xl bg-[#0D1628] border border-white/10 p-6 space-y-3">
          <Smartphone className="w-6 h-6 text-violet-400" />
          <h2 className="text-lg font-extrabold text-white">الربط الآمن لجوال الحكم</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            يمسح الحكم رمز QR من جواله وتعتمد الشاشة الرئيسية طلبه. لا يحتاج باقي اللاعبين إلى جوالات أو حسابات، ولا تصل الإجابات إلى الشاشة المشتركة مطلقاً.
          </p>
        </div>

        <div className="rounded-2xl bg-[#0D1628] border border-white/10 p-6 space-y-3">
          <Shield className="w-6 h-6 text-emerald-400" />
          <h2 className="text-lg font-extrabold text-white">عدالة المؤقت</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            لا يُخصم أي جزء من وقت الفريق أثناء تحميل الصورة الجديدة، وتُوقف الجولة مؤقتاً تلقائياً إذا انقطع اتصال الشاشة أو جوال الحكم.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 pt-2">
        <button
          type="button"
          onClick={() => onNavigate('/setup')}
          className="px-7 py-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-extrabold transition-colors cursor-pointer"
        >
          إعداد مباراة جديدة
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/trial')}
          className="px-6 py-3.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-bold transition-colors cursor-pointer"
        >
          تجربة على جهاز واحد
        </button>
      </div>
    </main>
  );
};
