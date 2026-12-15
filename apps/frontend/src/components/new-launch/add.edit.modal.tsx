'use client';

import dynamic from 'next/dynamic';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';

// Trình soạn bài là phần nặng nhất của hub (TipTap, CopilotKit, cài đặt của mọi
// kênh, emoji…), nên chỉ tải khi mở, không tải cùng trang Lịch.
export const AddEditModal = dynamic(
  () =>
    import(
      '@gitroom/frontend/components/new-launch/add.edit.modal.inner'
    ).then((m) => m.AddEditModal),
  { ssr: false, loading: () => <LoadingComponent /> }
);
