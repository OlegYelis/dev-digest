"use client";

import { useTranslations } from "next-intl";
import { IconBtn } from "@devdigest/ui";
import { s } from "./styles";

export function CommandList({ commands }: { commands: string[] }) {
  const t = useTranslations("onboarding");
  return (
    <ol style={s.list}>
      {commands.map((cmd, i) => (
        <li key={`${i}-${cmd}`} style={s.row}>
          <span style={s.num}>{i + 1}</span>
          <code className="mono" style={s.cmd}>{cmd}</code>
          <IconBtn icon="Copy" label={t("copyCommand")} onClick={() => void navigator.clipboard?.writeText(cmd)} />
        </li>
      ))}
    </ol>
  );
}
