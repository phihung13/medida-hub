'use client';

import dynamic from 'next/dynamic';

// Bảng số liệu kéo theo chart.js (~200 KB): chỉ tải khi mở.
export const StatisticsModal = dynamic(
  () =>
    import('@gitroom/frontend/components/launches/statistics').then(
      (m) => m.StatisticsModal
    ),
  { ssr: false }
);
