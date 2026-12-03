import React, { useMemo } from 'react';

interface ConfettiBurstProps {
  active: boolean;
  reducedMotion?: boolean;
  primaryColor?: string;
  secondaryColor?: string;
}

export const ConfettiBurst: React.FC<ConfettiBurstProps> = ({
  active,
  reducedMotion = false,
  primaryColor = '#8B5CF6',
  secondaryColor = '#06B6D4',
}) => {
  const pieces = useMemo(
    () =>
      Array.from({ length: 28 }).map((_, i) => ({
        id: i,
        left: `${(i * 37) % 100}%`,
        delay: `${(i % 7) * 0.14}s`,
        duration: `${2.2 + (i % 5) * 0.35}s`,
        color: i % 3 === 0 ? primaryColor : i % 3 === 1 ? secondaryColor : '#F59E0B',
        size: 8 + (i % 4) * 3,
      })),
    [primaryColor, secondaryColor],
  );

  if (!active || reducedMotion) return null;

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-40" aria-hidden="true">
      <style>{`
        @keyframes shoofhaFall {
          0% { transform: translateY(-20px) rotate(0deg); opacity: 0.95; }
          100% { transform: translateY(105vh) rotate(360deg); opacity: 0; }
        }
      `}</style>
      {pieces.map(p => (
        <span
          key={p.id}
          style={{
            position: 'absolute',
            top: '-20px',
            left: p.left,
            width: `${p.size}px`,
            height: `${p.size * 0.6}px`,
            backgroundColor: p.color,
            borderRadius: '2px',
            animation: `shoofhaFall ${p.duration} linear ${p.delay} infinite`,
          }}
        />
      ))}
    </div>
  );
};
