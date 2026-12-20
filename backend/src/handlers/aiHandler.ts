import { imageAnalysisSchema, voiceQuerySchema } from '../middleware/validation.js';
import { analyzeRoadImage, answerVoiceQuery } from '../services/aiService.js';
import { fail, ok, type ApiRequest, type ApiResponse } from './httpTypes.js';

export async function handleImageAnalysis(req: ApiRequest): Promise<ApiResponse> {
  const parsed = imageAnalysisSchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Valid base64 road image and mimeType are required.', parsed.error.flatten());
  }

  const result = await analyzeRoadImage(
    parsed.data.imageBase64,
    parsed.data.mimeType,
    parsed.data.userHint
  );
  return ok({ analysis: result });
}

export async function handleVoiceQuery(req: ApiRequest): Promise<ApiResponse> {
  const parsed = voiceQuerySchema.safeParse(req.body);
  if (!parsed.success) {
    return fail(400, 'Valid voice query text is required.', parsed.error.flatten());
  }

  const result = await answerVoiceQuery(parsed.data.query, {
    ...parsed.data.context,
    language: parsed.data.language,
  });
  return ok(result);
}
