import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

interface OfflineIndicatorProps {
  lang: 'zh' | 'en';
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang }) => {
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex shrink-0 items-center justify-center gap-2 border-b border-[#C4922A]/40 bg-[#C4922A]/15 px-4 py-1.5 text-xs text-[#E5B85C]"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>
        {lang === 'zh'
          ? '当前处于纯离线模式 — 所有浏览器端统计分析、Data Explorer、VSM 与报告导出均可正常使用。'
          : 'Offline mode active — All browser statistical engines, Data Explorer, VSM, and exports remain fully available.'}
      </span>
    </div>
  );
};
