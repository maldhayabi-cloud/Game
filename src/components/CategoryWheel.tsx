import React, { useEffect, useState } from 'react';
import type { WheelSpinState } from '../../shared/types';

interface CategoryWheelProps {
  wheelSpin: WheelSpinState;
  categoryNames: Record<string, string>;
  reducedMotion?: boolean;
}

const WHEEL_COLORS = [
  '#7C3AED',
  '#0891B2',
  '#2563EB',
  '#0D9488',
  '#9333EA',
  '#0284C7',
  '#4F46E5',
  '#059669',
  '#6D28D9',
  '#0E7490',
];

export const CategoryWheel: React.FC<CategoryWheelProps> = ({
  wheelSpin,
  categoryNames,
  reducedMotion = false,
}) => {
  const cats = wheelSpin.availableCategoryIds;
  const n = Math.max(1, cats.length);
  const segAngle = 360 / n;
  const targetIdx = Math.max(0, cats.indexOf(wheelSpin.targetCategoryId));

  // Pointer is at top (270deg in standard SVG coordinates, or -90deg).
  // Segment i center in local wheel coords starts at i * segAngle + segAngle/2 from top (0deg)
  const targetCenter = targetIdx * segAngle + segAngle / 2;
  const finalRotation = 360 * 5 + (360 - targetCenter);

  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    if (reducedMotion) {
      setRotation(finalRotation);
      return;
    }
    const raf = requestAnimationFrame(() => {
      setRotation(finalRotation);
    });
    return () => cancelAnimationFrame(raf);
  }, [finalRotation, reducedMotion]);

  const radius = 150;
  const cx = 170;
  const cy = 170;

  const polarToCartesian = (r: number, angleDeg: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative w-[300px] h-[300px] sm:w-[340px] sm:h-[340px]">
        {/* Top pointer */}
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-2 z-20 w-0 h-0 border-l-[14px] border-r-[14px] border-t-[26px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow-lg"
          aria-hidden="true"
        />

        <svg
          viewBox="0 0 340 340"
          className="w-full h-full drop-shadow-2xl"
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: reducedMotion
              ? 'none'
              : `transform ${Math.max(400, wheelSpin.spinDurationMs - 200)}ms cubic-bezier(0.12, 0.85, 0.22, 1)`,
          }}
        >
          {cats.map((catId, i) => {
            const start = i * segAngle;
            const end = (i + 1) * segAngle;
            const p1 = polarToCartesian(radius, start);
            const p2 = polarToCartesian(radius, end);
            const largeArc = segAngle > 180 ? 1 : 0;
            const d = `M ${cx} ${cy} L ${p1.x} ${p1.y} A ${radius} ${radius} 0 ${largeArc} 1 ${p2.x} ${p2.y} Z`;
            const mid = start + segAngle / 2;
            const label = categoryNames[catId] || catId;
            return (
              <g key={catId}>
                <path d={d} fill={WHEEL_COLORS[i % WHEEL_COLORS.length]} stroke="#070D19" strokeWidth="2.5" />
                <text
                  x={cx}
                  y={cy - radius * 0.62}
                  fill="#FFFFFF"
                  fontSize={n > 7 ? '11' : '13'}
                  fontWeight="700"
                  textAnchor="middle"
                  transform={`rotate(${mid} ${cx} ${cy})`}
                >
                  {label.length > 16 ? `${label.slice(0, 15)}…` : label}
                </text>
              </g>
            );
          })}
          <circle cx={cx} cy={cy} r="28" fill="#0F172A" stroke="#F8FAFC" strokeWidth="4" />
        </svg>
      </div>

      <div className="text-center">
        <p className="text-slate-400 text-sm mb-1">يتم الآن اختيار تصنيف الجولة عشوائياً...</p>
        <p className="text-xl font-bold text-amber-300">
          {categoryNames[wheelSpin.targetCategoryId] || ''}
        </p>
      </div>
    </div>
  );
};
