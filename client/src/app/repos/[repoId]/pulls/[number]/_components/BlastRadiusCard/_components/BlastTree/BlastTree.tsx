"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Icon, MonoLink } from "@devdigest/ui";
import { githubBlobUrl } from "@/lib/github-urls";
import type { BlastRadius } from "@/lib/types";
import { s } from "./styles";

interface BlastTreeProps {
  downstream: BlastRadius["downstream"];
  repoFullName: string | null;
  headSha: string;
}

/** Expandable symbol → callers (`file:line` GitHub links) → endpoint/cron badges. First symbol starts open. */
export function BlastTree({ downstream, repoFullName, headSha }: BlastTreeProps) {
  const t = useTranslations("blast");
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    downstream[0] ? { [downstream[0].symbol]: true } : {},
  );

  return (
    <div style={s.root}>
      {downstream.map((d) => {
        const isOpen = !!open[d.symbol];
        return (
          <div key={d.symbol}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen((o) => ({ ...o, [d.symbol]: !o[d.symbol] }))}
              style={{ ...s.rowBtn, background: isOpen ? "var(--bg-hover)" : "transparent" }}
            >
              <Icon.ChevronRight size={13} style={{ ...s.chevron, transform: isOpen ? "rotate(90deg)" : "none" }} />
              <Icon.Code size={13} style={{ color: "var(--accent)" }} />
              <span className="mono" style={s.symbol}>{`${d.symbol}()`}</span>
              <span style={s.count}>{t("callerCount", { count: d.callers.length })}</span>
            </button>
            {isOpen && (
              <div style={s.body}>
                {d.callers.map((c) => {
                  const label = `${c.file}:${c.line}`;
                  return (
                    <div key={`${c.name}|${label}`} style={s.caller}>
                      <Icon.CornerDownRight size={13} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                      {/* Long paths: the folder part shrinks with an ellipsis, `file:line` stays visible; full path in the tooltip. */}
                      <span title={label} style={s.callerPath}>
                        {repoFullName ? (
                          <MonoLink href={githubBlobUrl(repoFullName, headSha, c.file, c.line)}>
                            <CallerPath file={c.file} line={c.line} />
                          </MonoLink>
                        ) : (
                          <span className="mono" style={s.callerText}>
                            <CallerPath file={c.file} line={c.line} />
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
                {d.endpoints_affected.length > 0 && (
                  <div style={s.badges}>
                    {d.endpoints_affected.map((e) => (
                      <Badge key={e} mono icon="Globe" color="var(--accent-text)" bg="var(--accent-bg)">
                        {e}
                      </Badge>
                    ))}
                  </div>
                )}
                {d.crons_affected.length > 0 && (
                  <div style={s.badges}>
                    {d.crons_affected.map((e) => (
                      <Badge key={e} mono icon="Clock" color="var(--warn)" bg="var(--warn-bg)">
                        {e}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function CallerPath({ file, line }: { file: string; line: number }) {
  const cut = file.lastIndexOf("/") + 1;
  // Split spans would give the link a spaced name ("src/ a.ts:1"), so assistive tech reads one hidden full label.
  return (
    <>
      <span style={s.srOnly}>{`${file}:${line}`}</span>
      <span aria-hidden="true" style={s.pathParts}>
        <span style={s.pathDir}>{file.slice(0, cut)}</span>
        <span style={s.pathFile}>{`${file.slice(cut)}:${line}`}</span>
      </span>
    </>
  );
}
