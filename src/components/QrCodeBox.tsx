import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  value: string;
  size?: number;
}

export const QrCodeBox: React.FC<QrCodeBoxProps> = ({ value, size = 220 }) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      color: { dark: '#070D19', light: '#FFFFFF' },
    })
      .then(url => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className="rounded-2xl bg-white/10 flex items-center justify-center text-slate-400 text-sm"
        style={{ width: size, height: size }}
      >
        جاري توليد الرمز...
      </div>
    );
  }

  return (
    <div className="p-3 bg-white rounded-2xl inline-block shadow-lg">
      <img src={dataUrl} alt="رمز استجابة سريعة لربط جهاز الحكم" width={size} height={size} className="block rounded-lg" />
    </div>
  );
};
