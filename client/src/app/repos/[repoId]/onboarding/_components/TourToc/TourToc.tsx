"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { sectionDomId } from "../SectionCard";
import { s } from "./styles";

/** "On this page" list; the active item follows the section in view (IntersectionObserver, when available). */
export function TourToc({ kinds }: { kinds: string[] }) {
  const t = useTranslations("onboarding");
  const [active, setActive] = React.useState<string | undefined>(kinds[0]);
  const key = kinds.join("|");

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.IntersectionObserver === "undefined") return;
    const byId = new Map(kinds.map((k) => [sectionDomId(k), k]));
    const io = new window.IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting && byId.has(e.target.id));
        if (hit) setActive(byId.get(hit.target.id));
      },
      { rootMargin: "0px 0px -60% 0px" },
    );
    for (const id of byId.keys()) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `kinds`
  }, [key]);

  return (
    <nav aria-label={t("toc")} style={s.nav}>
      <div style={s.label}>{t("toc")}</div>
      {kinds.map((kind) => (
        <button
          key={kind}
          type="button"
          style={{ ...s.item, ...(kind === active ? s.active : null) }}
          aria-current={kind === active ? "true" : undefined}
          onClick={() => {
            setActive(kind);
            document.getElementById(sectionDomId(kind))?.scrollIntoView?.({ behavior: "smooth", block: "start" });
          }}
        >
          {t.has(`sections.${kind}`) ? t(`sections.${kind}`) : kind}
        </button>
      ))}
    </nav>
  );
}
