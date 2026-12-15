'use client';

import dynamic from 'next/dynamic';

// Ô nhập có gợi ý AI, chỉ tải CopilotKit khi ô này thật sự hiện ra.
export const CopilotTextarea = dynamic(
  () =>
    import(
      '@gitroom/frontend/components/copilot/copilot.textarea.inner'
    ).then((m) => m.ScopedCopilotTextarea),
  { ssr: false, loading: () => <div className="min-h-40" /> }
);
