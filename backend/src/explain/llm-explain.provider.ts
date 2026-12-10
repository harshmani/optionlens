import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import {
  ExplainService,
  ExplainStrategyInput,
  ExplainStrategyResult,
} from './explain.interface';
import { EXPLAIN_SYSTEM_PROMPT, buildExplainUserPrompt } from './explain.prompt';

@Injectable()
export class LlmExplainProvider implements ExplainService {
  private readonly logger = new Logger(LlmExplainProvider.name);

  async explain(input: ExplainStrategyInput): Promise<ExplainStrategyResult> {
    const provider = (process.env.LLM_PROVIDER || 'openai').toLowerCase();
    const apiKey = process.env.LLM_API_KEY?.trim();

    if (!apiKey) {
      throw new ServiceUnavailableException(
        'LLM_API_KEY is not configured. Switch LLM_PROVIDER=mock or provide an API key.',
      );
    }

    const userPrompt = buildExplainUserPrompt(input);

    if (provider === 'gemini') {
      return this.callGemini(apiKey, userPrompt);
    }
    return this.callOpenAiCompatible(apiKey, userPrompt);
  }

  private async callOpenAiCompatible(
    apiKey: string,
    userPrompt: string,
  ): Promise<ExplainStrategyResult> {
    const baseUrl = (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const model = process.env.LLM_MODEL || 'gpt-4o-mini';

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: EXPLAIN_SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      this.logger.error(`OpenAI-compatible API error (${response.status}): ${text}`);
      throw new ServiceUnavailableException('The LLM explanation service returned an error.');
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new ServiceUnavailableException('The LLM explanation service returned an empty response.');
    }

    return {
      explanation: content,
      provider: 'openai',
      model,
    };
  }

  private async callGemini(apiKey: string, userPrompt: string): Promise<ExplainStrategyResult> {
    const model = process.env.LLM_MODEL || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: EXPLAIN_SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.2 },
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      this.logger.error(`Gemini API error (${response.status}): ${text}`);
      throw new ServiceUnavailableException('The Gemini explanation service returned an error.');
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!content) {
      throw new ServiceUnavailableException('Gemini returned an empty response.');
    }

    return {
      explanation: content,
      provider: 'gemini',
      model,
    };
  }
}
