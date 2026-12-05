// Planner con OpenAI (Chat Completions, salida estructurada con json_schema estricto).
import { providerJson, type HttpOptions } from './http.js';
import { PipelineError, type Planner, type PlanRequest } from './types.js';

export const DEFAULT_OPENAI_MODEL = 'gpt-4.1';

export function openAiPlanner(options: HttpOptions & { model?: string; baseUrl?: string } = {}): Planner {
  const model = options.model || DEFAULT_OPENAI_MODEL;
  const base = options.baseUrl ?? 'https://api.openai.com';
  return {
    async check(apiKey) {
      await providerJson(
        'OpenAI',
        `${base}/v1/models`,
        { headers: { authorization: `Bearer ${apiKey}` } },
        { ...options, timeoutMs: options.timeoutMs ?? 10_000 },
        0,
      );
    },
    async plan({ apiKey, system, user, images, schema, signal, maxTokens }: PlanRequest) {
      const content = images.length
        ? [{ type: 'text', text: user }, ...images.map((url) => ({ type: 'image_url', image_url: { url } }))]
        : user;
      const json = (await providerJson(
        'OpenAI',
        `${base}/v1/chat/completions`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content },
            ],
            response_format: { type: 'json_schema', json_schema: { name: 'emitir_plan', strict: true, schema } },
            max_completion_tokens: maxTokens ?? 12_000,
          }),
          signal,
        },
        maxTokens ? { timeoutMs: 420_000, ...options } : options,
      )) as { choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[] };
      const choice = json.choices?.[0];
      if (choice?.message?.refusal) throw new PipelineError('OpenAI ha rechazado la petición por su contenido.');
      if (choice?.finish_reason === 'length') throw new PipelineError('La respuesta de OpenAI se ha cortado. Acorta el encargo.');
      try {
        return JSON.parse(choice?.message?.content ?? '') as unknown;
      } catch {
        throw new PipelineError('OpenAI ha devuelto una respuesta que no se puede leer.');
      }
    },
  };
}
