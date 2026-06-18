import OpenAI from 'openai';

import { getEnv } from '@/lib/config/env';
import { getOpenAiApiKey } from '@/lib/dashboard/preferences';

export function getOpenAiClient(): OpenAI | null {
  const apiKey = getOpenAiApiKey();
  if (apiKey === null) {
    return null;
  }

  return new OpenAI({
    apiKey,
    timeout: getEnv().AI_REQUEST_TIMEOUT_MS,
  });
}
