import { inferSchema, schemaModule } from './infer';

export const MAX_INPUT_CHARS = 20_000_000;
export const PREVIEW_CHARS = 50_000;

export function analyzeTexts(texts: readonly string[]) {
  if (texts.reduce((sum, text) => sum + text.length, 0) > MAX_INPUT_CHARS) {
    throw new Error('Samples exceed the 20 million character limit. Split the response into smaller samples.');
  }
  const start = performance.now();
  const samples: unknown[] = texts.map((text, index) => {
    try { return JSON.parse(text) as unknown; }
    catch (error) { throw new Error(`Sample ${index + 1}: ${error instanceof Error ? error.message : 'Invalid JSON'}`); }
  });
  const report = inferSchema(samples);
  if (report.code.length > 1_000_000) throw new Error('Generated schema exceeds one million characters. Split the response into smaller samples.');
  return { ...report, module: schemaModule(report), durationMs: Math.round(performance.now() - start),
    responsePreview: texts[0]?.slice(0, PREVIEW_CHARS) ?? '',
    responseTruncated: (texts[0]?.length ?? 0) > PREVIEW_CHARS };
}

export type Analysis = ReturnType<typeof analyzeTexts>;
export type WorkerReply = { result: Analysis } | { error: string };
