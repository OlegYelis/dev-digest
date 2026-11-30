/* Route-level error boundary for every page under the root layout. Kept free of
   AppShell on purpose: if the shell itself threw, re-rendering it would throw again. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { ErrorState } from "@devdigest/ui";

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("common");

  React.useEffect(() => {
    console.error(error);
  }, [error]);

  return <ErrorState fullScreen title={t("errorBoundary.title")} body={t("errorBoundary.body")} onRetry={reset} />;
}
