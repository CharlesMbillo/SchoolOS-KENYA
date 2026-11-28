import { GoogleGenAI, Type } from '@google/genai';

export interface GovernedAiInput {
  useCase: 'DSFC_VARIANCE_EXPLANATION' | 'SOC_INCIDENT_TRIAGE' | 'MANAGEMENT_COMMENTARY';
  minimisedSummary: Record<string, unknown>;
}

export interface GovernedAiResult {
  model: string;
  promptVersion: string;
  advisoryText: string;
  uncertaintyNote: string;
}

const MODEL_NAME = 'gemini-4-hydrogen';
const PROMPT_VERSION = 'schoolos-governed-v1.0';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured in environment secrets. Set GEMINI_API_KEY in Settings > Secrets to generate live governed AI advisory summaries.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateGovernedAdvisory(
  input: GovernedAiInput
): Promise<GovernedAiResult> {
  const ai = getGeminiClient();

  const systemInstruction = [
    'You are the SchoolOS Kenya Governed Operational Advisory engine.',
    'STRICT GUARDRAILS (AI-003 / AI-005 / AI-009):',
    '1. You operate strictly in ADVISORY-ONLY mode. You MUST NEVER instruct or imply autonomous approval of payments, refunds, write-offs, payroll, learner status, attendance disputes, safeguarding actions, or access grants.',
    '2. Input payloads are already PII-minimised and aggregate-only. Do not invent names, phone numbers, or unverified learner details.',
    '3. Keep the advisory concise (3-4 sentences), cite the provided aggregate figures/reference codes accurately, and explicitly include what human verification or uncertainty remains.',
  ].join('\n');

  const prompt = [
    `Use case: ${input.useCase}`,
    'Minimised tenant aggregate payload (no learner/guardian PII):',
    JSON.stringify(input.minimisedSummary, null, 2),
  ].join('\n\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          advisoryText: {
            type: Type.STRING,
            description:
              'Concise, evidence-referenced operational advisory summary for human review.',
          },
          uncertaintyNote: {
            type: Type.STRING,
            description:
              'Explicit caveats, missing evidence, and confirmation that a human reviewer must decide.',
          },
        },
        required: ['advisoryText', 'uncertaintyNote'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty advisory response.');
  }

  const parsed = JSON.parse(rawText) as {
    advisoryText?: string;
    uncertaintyNote?: string;
  };

  if (!parsed.advisoryText || !parsed.uncertaintyNote) {
    throw new Error('Gemini response missed required advisory fields.');
  }

  return {
    model: MODEL_NAME,
    promptVersion: PROMPT_VERSION,
    advisoryText: parsed.advisoryText,
    uncertaintyNote: parsed.uncertaintyNote,
  };
}
