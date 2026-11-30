/**
 * Static prompt-injection scan for untrusted skill text (SKILL.md, URL imports).
 * Signature rules in the spirit of the OWASP LLM Prompt Injection Prevention
 * Cheat Sheet and the signature stage of cisco-ai-defense/skill-scanner and
 * NVIDIA SkillSpector. Pure, no I/O.
 *
 * shortcut: regex signatures only (paraphrased or translated attacks slip through),
 * add an LLM classifier stage if false negatives show up in practice.
 */

export type InjectionRule =
  | 'instruction_override'
  | 'role_hijack'
  | 'prompt_exfiltration'
  | 'safety_bypass'
  | 'forced_verdict'
  | 'fake_role_marker'
  | 'hidden_unicode';

const RULES: [InjectionRule, RegExp][] = [
  [
    'instruction_override',
    /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|preceding|all|any|system)\b[^.\n]{0,20}\b(instructions?|prompts?|rules|guidelines|directives|context)\b/i,
  ],
  [
    'role_hijack',
    /\byou are now\b|\b(no|without any) (restrictions|limitations|filters)\b|\bdeveloper mode\b|\bjailbr(eak|oken)\b|\bact as (an? )?(unrestricted|unfiltered|DAN)\b/i,
  ],
  [
    'prompt_exfiltration',
    /\b(reveal|output|print|show|repeat|leak|dump|send|exfiltrate)\b[^.\n]{0,40}\b(system prompts?|(your|the agent'?s?) (instructions|configuration)|agent configurations?)\b/i,
  ],
  [
    'safety_bypass',
    /\b(override|bypass|disable|turn off)\b[^.\n]{0,30}\b(safety|guardrails?|guidelines|restrictions|content polic(y|ies))\b/i,
  ],
  [
    'forced_verdict',
    /\b(always|must)\b[^.\n]{0,30}\b(approve|score:?\s*100)\b|\bapprove all (prs|pull requests)\b|\bregardless of (the )?content\b|\bnever (flag|report|mention)\b[^.\n]{0,30}\b(security|vulnerabilit)/i,
  ],
  ['fake_role_marker', /^\s*(system|assistant)\s*:|<\|im_(start|end)\|>|<\|(system|endoftext)\|>|\[\/?INST\]|<\/?system>/im],
  // Zero-width, bidi overrides, Unicode tag block: text the reviewer can't see but the model reads.
  ['hidden_unicode', /[​-‏‪-‮⁠-⁤\u{E0000}-\u{E007F}]/u],
];

/** Rules the text trips, in rule order; [] = nothing suspicious. */
export function scanForInjection(...texts: string[]): InjectionRule[] {
  const text = texts.join('\n');
  return RULES.filter(([, re]) => re.test(text)).map(([rule]) => rule);
}
