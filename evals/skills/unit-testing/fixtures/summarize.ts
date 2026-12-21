import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import type { LLMProvider } from '@devdigest/shared';

const SummarySchema = z.object({
  headline: z.string(),
  risks: z.array(
    z.object({
      file: z.string(),
      severity: z.enum(['low', 'medium', 'high']),
      note: z.string(),
    }),
  ),
});

export interface PrSummary {
  id: string;
  createdAt: string;
  headline: string;
  highRiskFiles: string[];
  riskCount: number;
}

export async function summarizePr(llm: LLMProvider, model: string, diffText: string): Promise<PrSummary> {
  const res = await llm.completeStructured({
    model,
    schema: SummarySchema,
    schemaName: 'PrSummary',
    messages: [
      { role: 'system', content: 'Summarize the pull request and list risky files.' },
      { role: 'user', content: diffText },
    ],
  });
  const highRiskFiles = [
    ...new Set(res.data.risks.filter((r) => r.severity === 'high').map((r) => r.file)),
  ];
  return {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    headline: res.data.headline.trim(),
    highRiskFiles,
    riskCount: res.data.risks.length,
  };
}
