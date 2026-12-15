'use client';

import { FC, ReactNode, useEffect } from 'react';
import { useVariables } from '@gitroom/react/helpers/variable.context';

export const SentryComponent: FC<{ children: ReactNode }> = ({ children }) => {
  const { sentryDsn: dsn, environment } = useVariables();

  useEffect(() => {
    if (!dsn) {
      return;
    }

    // Sentry (~0,5 MB JS) chỉ tải khi có DSN.
    import('@gitroom/react/sentry/initialize.sentry.client').then((m) =>
      m.initializeSentryClient(environment, dsn)
    );
  }, [dsn]);

  // Always render children - don't block the app
  return <>{children}</>;
};
