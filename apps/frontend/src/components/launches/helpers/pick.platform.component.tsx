'use client';

import dynamic from 'next/dynamic';

// Nạp khi cần: phần bên trong kéo theo CopilotKit.
export const PickPlatforms = dynamic(
  () =>
    import(
      '@gitroom/frontend/components/launches/helpers/pick.platform.inner'
    ).then((m) => m.PickPlatforms),
  { ssr: false }
);
