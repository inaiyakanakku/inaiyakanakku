import React, { Suspense, lazy, useEffect, useState } from 'react';
import { OPEN_EMAIL_COMPOSE_EVENT, type OpenEmailComposeOptions } from '@/lib/emailCompose';

const InnerUniversalEmailComposerHost = lazy(() =>
  import('@/components/common/UniversalEmailCompose').then((m) => ({
    default: m.UniversalEmailComposerHost,
  }))
);

/**
 * Lightweight listener stub mounted in App.tsx. The heavy UniversalEmailCompose
 * + @tiptap bundle is only fetched once the user invokes Email Compose.
 */
export function LazyEmailComposerHost({
  token,
  companyId,
}: {
  token: string;
  companyId: string;
}) {
  const [activated, setActivated] = useState(false);
  const [initialOptions, setInitialOptions] = useState<OpenEmailComposeOptions | undefined>(undefined);

  useEffect(() => {
    if (activated) return;
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<OpenEmailComposeOptions>;
      setInitialOptions(custom.detail || {});
      setActivated(true);
    };
    window.addEventListener(OPEN_EMAIL_COMPOSE_EVENT, handler);
    return () => window.removeEventListener(OPEN_EMAIL_COMPOSE_EVENT, handler);
  }, [activated]);

  if (!activated || !token || !companyId) return null;

  return (
    <Suspense fallback={null}>
      <InnerUniversalEmailComposerHost
        token={token}
        companyId={companyId}
        initialOptions={initialOptions}
      />
    </Suspense>
  );
}
