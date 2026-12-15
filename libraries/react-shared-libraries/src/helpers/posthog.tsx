'use client';

import { FC, ReactNode, useEffect } from 'react';
// posthog-js (~150 KB) chỉ tải khi có key. Nơi cần gửi sự kiện thì import động
// 'posthog-js' (cùng một instance), xem use.fire.events.ts.
export const PHProvider: FC<{
  children: ReactNode;
  phkey?: string;
  host?: string;
}> = ({ children, phkey, host }) => {
  useEffect(() => {
    if (!phkey || !host) {
      return;
    }
    import('posthog-js').then(({ default: posthog }) =>
      posthog.init(phkey, {
        api_host: host,
        person_profiles: 'identified_only',
        capture_pageview: false, // Disable automatic pageview capture, as we capture manually
      })
    );
  }, []);
  return <>{children}</>;
};
