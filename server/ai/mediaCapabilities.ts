import 'server-only';
import { PROVIDER_CATALOG } from '@/lib/providerCatalog';
import { resolveAiProviderInput } from '@/server/ai/client';

export type MediaAiCapabilityKey =
  | 'text_generation'
  | 'image_generation'
  | 'image_editing'
  | 'video_generation'
  | 'document_generation'
  | 'model3d_generation'
  | 'embedding';

export type MediaAiCapabilityMatrix = Record<MediaAiCapabilityKey, boolean>;

export interface ProviderCapabilitySummary {
  providerKey: string;
  providerName: string;
  defaultModel: string;
  capabilities: MediaAiCapabilityMatrix;
}

export interface MediaAiCapabilitiesReport {
  capabilities: MediaAiCapabilityMatrix;
  activeProviders: ProviderCapabilitySummary[];
}

/**
 * Explicit capability declarations per AI provider adapter.
 * Capabilities are NEVER guessed from model name strings.
 * Only capabilities with a verified server-side adapter are marked true.
 */
const VERIFIED_PROVIDER_CAPABILITIES: Record<string, MediaAiCapabilityMatrix> = {
  'ai:gemini': {
    text_generation: true,
    image_generation: false,
    image_editing: false,
    video_generation: false,
    document_generation: false,
    model3d_generation: false,
    embedding: false,
  },
  'ai:openai': {
    text_generation: true,
    image_generation: false,
    image_editing: false,
    video_generation: false,
    document_generation: false,
    model3d_generation: false,
    embedding: false,
  },
  'ai:anthropic': {
    text_generation: true,
    image_generation: false,
    image_editing: false,
    video_generation: false,
    document_generation: false,
    model3d_generation: false,
    embedding: false,
  },
  'ai:groq': {
    text_generation: true,
    image_generation: false,
    image_editing: false,
    video_generation: false,
    document_generation: false,
    model3d_generation: false,
    embedding: false,
  },
  'ai:openrouter': {
    text_generation: true,
    image_generation: false,
    image_editing: false,
    video_generation: false,
    document_generation: false,
    model3d_generation: false,
    embedding: false,
  },
  'ai:deepseek': {
    text_generation: true,
    image_generation: false,
    image_editing: false,
    video_generation: false,
    document_generation: false,
    model3d_generation: false,
    embedding: false,
  },
  'ai:ollama': {
    text_generation: true,
    image_generation: false,
    image_editing: false,
    video_generation: false,
    document_generation: false,
    model3d_generation: false,
    embedding: false,
  },
  'ai:custom': {
    text_generation: true,
    image_generation: false,
    image_editing: false,
    video_generation: false,
    document_generation: false,
    model3d_generation: false,
    embedding: false,
  },
};

export const EMPTY_MEDIA_AI_CAPABILITIES: MediaAiCapabilityMatrix = {
  text_generation: false,
  image_generation: false,
  image_editing: false,
  video_generation: false,
  document_generation: false,
  model3d_generation: false,
  embedding: false,
};

/**
 * Pure aggregator for verified capabilities across active AI providers.
 */
export function aggregateMediaAiCapabilities(
  activeProviders: Array<{
    providerKey: string;
    providerName: string;
    defaultModel: string;
    enabled: boolean;
    ready: boolean;
  }>
): MediaAiCapabilitiesReport {
  const combined: MediaAiCapabilityMatrix = { ...EMPTY_MEDIA_AI_CAPABILITIES };
  const summaries: ProviderCapabilitySummary[] = [];

  for (const p of activeProviders) {
    if (!p.enabled || !p.ready) continue;
    const caps = VERIFIED_PROVIDER_CAPABILITIES[p.providerKey] ?? EMPTY_MEDIA_AI_CAPABILITIES;
    summaries.push({
      providerKey: p.providerKey,
      providerName: p.providerName,
      defaultModel: p.defaultModel,
      capabilities: { ...caps },
    });
    for (const key of Object.keys(combined) as MediaAiCapabilityKey[]) {
      if (caps[key]) combined[key] = true;
    }
  }

  return {
    capabilities: combined,
    activeProviders: summaries,
  };
}

export async function getConfiguredMediaAiCapabilities(): Promise<MediaAiCapabilitiesReport> {
  const aiDefs = PROVIDER_CATALOG.filter((p) => p.group === 'ai');
  const resolvedList = await Promise.all(
    aiDefs.map(async (def) => {
      const input = await resolveAiProviderInput(def.key);
      if (!input) return null;
      const hasKey = Boolean(input.def.keyless || input.apiKey);
      const hasUrl = Boolean(input.def.adapterType === 'google_gemini' || input.baseUrl);
      return {
        providerKey: def.key,
        providerName: def.name,
        defaultModel: input.defaultModel,
        enabled: input.enabled,
        ready: hasKey && hasUrl,
      };
    })
  );

  return aggregateMediaAiCapabilities(
    resolvedList.filter((item): item is NonNullable<typeof item> => Boolean(item))
  );
}
