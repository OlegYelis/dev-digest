import type { Provider } from "@devdigest/shared";

/** Constants shared by the /agents route tree (list + editor). */

/** Selectable LLM providers in the create form and the Config tab. */
export const PROVIDER_OPTIONS: readonly Provider[] = ["openai", "anthropic", "openrouter"];
