import OpenAI from 'openai';

export const EMBEDDING_DIMENSIONS = 1536;

let client: OpenAI | undefined;
const getClient = () => (client ??= new OpenAI({ maxRetries: 5 })); // backoff on 429 and 5xx

/**
 * Embeds one request's worth of texts and returns vectors in input order.
 * Batching is the caller's job (scripts/embed.ts sends 100 per call); the OpenAI
 * request cap is 2048 inputs / 300k tokens, so keep batches at or under 100.
 */
export async function embedTexts(texts: string[], model: string): Promise<number[][]> {
  if (texts.length === 0) return [];
  const res = await getClient().embeddings.create({
    model,
    input: texts,
    dimensions: EMBEDDING_DIMENSIONS,
  });
  const out = [...res.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
  if (out.length !== texts.length) {
    throw new Error(`embedTexts: expected ${texts.length} vectors, got ${out.length}`);
  }
  return out;
}
