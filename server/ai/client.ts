import 'server-only';
import { GoogleGenAI } from '@google/genai';
import {
  AIClientError,
  assertSafeRemoteAiEndpoint,
  createAIClient,
  type ChatRequest,
  type ChatResult,
} from '@tuanmjnh/tm-ai-client';
import { parseUpstreamAiError } from '@tuanmjnh/tm-utils';
import {
  getFallbackModelsForProvider,
  PROVIDER_CATALOG,
  type ProviderDefinition,
  type ProviderModelItem,
} from '@/lib/providerCatalog';
import { resolveProviderRuntime, sanitizeProviderModels } from '@/server/providers/runtime';

export interface ResolvedAiClientInput {
  def: ProviderDefinition;
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  enabled: boolean;
}

export async function resolveAiProviderInput(
  key: string,
  overrides?: { baseUrl?: string; apiKey?: string }
): Promise<ResolvedAiClientInput | null> {
  const def = PROVIDER_CATALOG.find((d) => d.key === key && d.group === 'ai');
  if (!def) return null;

  const runtime = await resolveProviderRuntime(def.key);
  const apiKey = (overrides?.apiKey?.trim() || runtime.secrets.apiKey || '').trim();
  const baseUrl = (
    overrides?.baseUrl?.trim() ||
    runtime.config.baseUrl ||
    def.defaultBaseUrl ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const defaultModel = (
    runtime.config.defaultModel ||
    getFallbackModelsForProvider(def)[0]?.id ||
    ''
  ).trim();

  return {
    def,
    apiKey,
    baseUrl,
    defaultModel,
    enabled: runtime.enabled,
  };
}

function resolveValidatedBaseUrl(def: ProviderDefinition, rawBaseUrl: string): string {
  const allowPrivate = Boolean(def.keyless);
  const parsed = assertSafeRemoteAiEndpoint(rawBaseUrl, {
    allowPrivate,
    trustClass: allowPrivate ? 'local' : 'public',
  });
  return parsed.toString().replace(/\/+$/, '');
}

/**
 * Instantiates a standalone `@tuanmjnh/tm-ai-client` client for any configured AI provider.
 * Google Gemini uses its official OpenAI-compatible endpoint for chat completions.
 */
export function buildTmAiClient(input: ResolvedAiClientInput) {
  const { def, apiKey, defaultModel } = input;
  const isAnthropic = def.adapterType === 'anthropic';
  const effectiveBaseUrl =
    def.adapterType === 'google_gemini'
      ? 'https://generativelanguage.googleapis.com/v1beta/openai'
      : resolveValidatedBaseUrl(def, input.baseUrl);
  const providerId = isAnthropic ? 'anthropic' : def.key.replace(/^ai:/, '');

  return createAIClient({
    endpoint: {
      provider: providerId,
      baseUrl: effectiveBaseUrl,
      apiKey: apiKey || undefined,
      model: defaultModel || undefined,
      mode: def.keyless ? 'local' : 'app',
    },
    allowKeyless: Boolean(def.keyless),
    timeoutMs: 25_000,
  });
}

async function fetchGeminiNativeModels(apiKey: string): Promise<ProviderModelItem[]> {
  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',
    {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(12_000),
    }
  );
  if (!res.ok) {
    const raw = await res.text().catch(() => '');
    const parsed = parseUpstreamAiError(raw, res.status);
    throw new Error(parsed.cleanMessage || `Gemini API returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    models?: Array<{
      name?: string;
      displayName?: string;
      description?: string;
      inputTokenLimit?: number;
      supportedGenerationMethods?: string[];
    }>;
  };
  const rawModels = Array.isArray(data.models) ? data.models : [];
  const mapped = rawModels
    .map((m) => {
      const id = typeof m.name === 'string' ? m.name.replace(/^models\//, '').trim() : '';
      const supportsGenerate = Array.isArray(m.supportedGenerationMethods)
        ? m.supportedGenerationMethods.includes('generateContent')
        : false;
      return {
        id,
        name: typeof m.displayName === 'string' ? m.displayName : undefined,
        description: typeof m.description === 'string' ? m.description : undefined,
        contextWindow: typeof m.inputTokenLimit === 'number' ? m.inputTokenLimit : undefined,
        ownedBy: 'Google',
        _priority: supportsGenerate ? 0 : 1,
      };
    })
    .filter((m) => Boolean(m.id))
    .sort((a, b) => a._priority - b._priority || a.id.localeCompare(b.id));

  return sanitizeProviderModels(mapped);
}

/**
 * Discovers live models using `@tuanmjnh/tm-ai-client` adapters (with native Google AI metadata).
 */
export async function discoverAiModels(
  key: string,
  overrides?: { baseUrl?: string; apiKey?: string }
): Promise<{ def: ProviderDefinition; models: ProviderModelItem[] }> {
  const input = await resolveAiProviderInput(key, overrides);
  if (!input) {
    throw new Error('Unknown AI provider');
  }
  if (!input.def.keyless && !input.apiKey) {
    throw new Error(`Missing API Key for ${input.def.name}`);
  }
  if (input.def.adapterType === 'google_gemini') {
    const models = await fetchGeminiNativeModels(input.apiKey);
    return { def: input.def, models };
  }
  if (!input.baseUrl) {
    throw new Error(`Missing Endpoint Base URL for ${input.def.name}`);
  }

  try {
    const client = buildTmAiClient(input);
    const result = await client.listModels();
    const mapped: ProviderModelItem[] = result.models
      .map((m) => ({
        id: m.id,
        name: m.label && m.label !== m.id ? m.label : undefined,
        ownedBy: input.def.name,
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
    return { def: input.def, models: sanitizeProviderModels(mapped) };
  } catch (err) {
    if (err instanceof AIClientError) {
      const parsed = parseUpstreamAiError(err.message, err.status);
      throw new Error(parsed.cleanMessage || err.message);
    }
    throw err;
  }
}

/**
 * Verifies live connectivity for an AI provider using `@tuanmjnh/tm-ai-client`.
 */
export async function testAiProviderConnection(
  key: string
): Promise<{ ok: boolean; status: number; message: string }> {
  const input = await resolveAiProviderInput(key);
  if (!input) {
    return { ok: false, status: 404, message: 'Unknown AI provider' };
  }
  if (!input.def.keyless && !input.apiKey) {
    return { ok: false, status: 400, message: `Missing API Key for ${input.def.name}` };
  }
  if (input.def.adapterType !== 'google_gemini' && !input.baseUrl) {
    return { ok: false, status: 400, message: 'Missing Endpoint Base URL' };
  }

  try {
    const { models } = await discoverAiModels(key);
    return {
      ok: true,
      status: 200,
      message: `${input.def.name} verified (${models.length} models available)`,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : `Unable to reach ${input.def.name}`;
    const parsed = parseUpstreamAiError(rawMsg);
    return {
      ok: false,
      status: 200,
      message: parsed.cleanMessage || rawMsg,
    };
  }
}

async function generateWithServerGeminiEnv(
  request: Omit<ChatRequest, 'model'> & { model?: string }
): Promise<{ providerKey: string; result: ChatResult } | null> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const model = 'gemini-4-hydrogen';
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const systemParts: string[] = [];
  const turns: Array<
    | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
    | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
  > = [];
  let singleUserPrompt = '';
  for (const msg of request.messages) {
    const text = typeof msg.content === 'string' ? msg.content.trim() : '';
    if (!text) continue;
    if (msg.role === 'system') {
      systemParts.push(text);
    } else if (msg.role === 'assistant') {
      turns.push({ type: 'model_output', content: [{ type: 'text', text }] });
    } else {
      singleUserPrompt = text;
      turns.push({ type: 'user_input', content: [{ type: 'text', text }] });
    }
  }

  if (turns.length === 0) {
    throw new Error('Empty prompt for AI generation.');
  }

  const input =
    turns.length === 1 && turns[0].type === 'user_input' ? singleUserPrompt : turns;

  const interaction = await ai.interactions.create({
    model,
    input,
    ...(systemParts.length > 0 ? { system_instruction: systemParts.join('\n\n') } : {}),
    ...(typeof request.maxTokens === 'number'
      ? { generation_config: { max_output_tokens: request.maxTokens } }
      : {}),
    store: false,
  });

  let content = typeof interaction.output_text === 'string' ? interaction.output_text.trim() : '';
  if (!content && Array.isArray(interaction.steps)) {
    content = interaction.steps
      .filter((step) => step.type === 'model_output')
      .flatMap((step) => (Array.isArray(step.content) ? step.content : []))
      .filter(
        (block): block is { type: 'text'; text: string } =>
          block.type === 'text' && typeof block.text === 'string'
      )
      .map((block) => block.text)
      .join('')
      .trim();
  }

  return {
    providerKey: 'ai:gemini',
    result: {
      content,
      model,
    } as ChatResult,
  };
}

/**
 * Runs a server-side chat completion against either a specific AI provider key,
 * the first enabled configured AI provider stored in MongoDB `provider_configs`,
 * or the server-side `GEMINI_API_KEY` via `@google/genai` Interactions API.
 */
export async function generateChatWithConfiguredAI(
  request: Omit<ChatRequest, 'model'> & { model?: string },
  preferredProviderKey?: string
): Promise<{ providerKey: string; result: ChatResult }> {
  const candidates = preferredProviderKey
    ? [preferredProviderKey]
    : PROVIDER_CATALOG.filter((p) => p.group === 'ai').map((p) => p.key);

  for (const key of candidates) {
    const input = await resolveAiProviderInput(key);
    if (!input || !input.enabled) continue;
    if (!input.def.keyless && !input.apiKey) continue;
    if (input.def.adapterType !== 'google_gemini' && !input.baseUrl) continue;

    const client = buildTmAiClient(input);
    const result = await client.chat({
      ...request,
      model: request.model || input.defaultModel,
    });
    return { providerKey: key, result };
  }

  if (!preferredProviderKey || preferredProviderKey === 'ai:gemini') {
    const fallback = await generateWithServerGeminiEnv(request);
    if (fallback) {
      return fallback;
    }
  }

  throw new Error('No enabled AI provider configured. Configure one in Settings -> AI Providers.');
}
