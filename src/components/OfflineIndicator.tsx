import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useApp } from '../context/AppContext';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { language } = useApp();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      <span>
        {language === 'ml'
          ? 'ഓഫ്‌ലൈൻ മോഡ് — സേവ് ചെയ്ത പാഠങ്ങളും PDF-കളും ടെസ്റ്റുകളും കാണാം'
          : 'Offline Mode — Viewing saved lessons, PDFs & tests'}
      </span>
    </div>
  );
};
