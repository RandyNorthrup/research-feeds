import { getOpenAiClient } from '@/lib/ai/client';
import { getEnv } from '@/lib/config/env';
import { recordOpenAiApiKeyTestResult } from '@/lib/dashboard/preferences';

const OPENAI_TEST_INPUT = 'Reply with exactly: ok';
const OPENAI_TEST_MAX_OUTPUT_TOKENS = 16;
const OPENAI_TEST_FAILURE_MESSAGE = 'OpenAI API key test failed. Check the key and model access.';

export type OpenAiKeyTestSummary = {
  status: 'success' | 'failed';
  message: string;
};

export async function testConfiguredOpenAiApiKey(): Promise<OpenAiKeyTestSummary> {
  const openai = getOpenAiClient();
  if (openai === null) {
    recordOpenAiApiKeyTestResult('failed', 'No OpenAI API key is configured.');
    return { status: 'failed', message: 'No OpenAI API key is configured.' };
  }

  try {
    await openai.responses.create({
      model: getEnv().OPENAI_SUMMARY_MODEL,
      input: OPENAI_TEST_INPUT,
      max_output_tokens: OPENAI_TEST_MAX_OUTPUT_TOKENS,
    });
    recordOpenAiApiKeyTestResult('success', null);
    return { status: 'success', message: 'OpenAI API key tested successfully.' };
  } catch {
    recordOpenAiApiKeyTestResult('failed', OPENAI_TEST_FAILURE_MESSAGE);
    return { status: 'failed', message: OPENAI_TEST_FAILURE_MESSAGE };
  }
}
