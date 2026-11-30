import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
let firebaseWebApiKey = '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as { apiKey?: string };
    firebaseWebApiKey = parsed.apiKey ?? '';
  } catch {
    firebaseWebApiKey = '';
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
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

async function requireFirebaseAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please log in again.' });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 8192) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  if (!firebaseWebApiKey) {
    res.status(500).json({ error: 'Firebase configuration missing on server.' });
    return;
  }
  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!lookupRes.ok) {
      res.status(401).json({ error: 'Session expired or unauthorized. Please log in again.' });
      return;
    }
    const payload = (await lookupRes.json()) as { users?: Array<{ localId?: string }> };
    if (!payload.users || payload.users.length === 0 || !payload.users[0]?.localId) {
      res.status(401).json({ error: 'User account not found.' });
      return;
    }
    next();
  } catch {
    res.status(401).json({ error: 'Unable to verify authentication session.' });
  }
}

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/wav',
  'audio/ogg',
  'audio/mp3',
  'audio/mpeg',
  'audio/aac',
  'audio/flac',
]);

interface ParsedGeminiError {
  httpStatus: number;
  userMessage: string;
  retryable: boolean;
}

function parseGeminiError(error: unknown): ParsedGeminiError {
  const errObj = error as { status?: number; code?: number; message?: string } | null;
  let code = typeof errObj?.status === 'number' ? errObj.status : typeof errObj?.code === 'number' ? errObj.code : 500;
  let rawMessage = error instanceof Error ? error.message : String(error);
  let apiStatus = '';

  // @google/genai often sets err.message to a JSON string like {"error":{"code":503,"message":"...","status":"UNAVAILABLE"}}
  if (rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: { code?: number; message?: string; status?: string };
        code?: number;
        message?: string;
        status?: string;
      };
      const inner = parsed.error ?? parsed;
      if (typeof inner.code === 'number') code = inner.code;
      if (typeof inner.message === 'string' && inner.message.trim()) rawMessage = inner.message.trim();
      if (typeof inner.status === 'string') apiStatus = inner.status;
    } catch {
      // keep rawMessage as-is
    }
  }

  const lower = rawMessage.toLowerCase();
  const isUnavailable =
    code === 503 ||
    apiStatus === 'UNAVAILABLE' ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('unavailable');
  const isRateLimit =
    code === 429 || apiStatus === 'RESOURCE_EXHAUSTED' || lower.includes('quota') || lower.includes('rate limit');
  const isTransientServer =
    code === 500 || code === 502 || code === 504 || lower.includes('fetch failed') || lower.includes('etimedout');
  const isAuthError =
    code === 401 ||
    code === 403 ||
    apiStatus === 'PERMISSION_DENIED' ||
    lower.includes('api key') ||
    lower.includes('api_key_invalid');

  if (isUnavailable) {
    return {
      httpStatus: 503,
      userMessage: 'Voice AI is temporarily busy due to high server demand. Please try again in a few seconds.',
      retryable: true,
    };
  }
  if (isRateLimit) {
    return {
      httpStatus: 429,
      userMessage: 'Voice AI request limit reached temporarily. Please wait a moment and try again.',
      retryable: true,
    };
  }
  if (isTransientServer) {
    return {
      httpStatus: 503,
      userMessage: 'Temporary connection issue with Voice AI. Please try again in a moment.',
      retryable: true,
    };
  }
  if (isAuthError) {
    return {
      httpStatus: 403,
      userMessage: 'Gemini API key permission issue. Please check GEMINI_API_KEY in Settings > Secrets.',
      retryable: false,
    };
  }

  return {
    httpStatus: code >= 400 && code < 600 ? code : 500,
    userMessage: rawMessage || 'Voice AI request failed. Please try again.',
    retryable: false,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const modelCooldownUntil = new Map<string, number>();

async function generateWithRetryAndFallback<T>(
  models: string[],
  runForModel: (model: string, attempt: number) => Promise<T>
): Promise<T> {
  let lastError: unknown;
  const now = Date.now();
  const orderedModels = [
    ...models.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now),
    ...models.filter((m) => (modelCooldownUntil.get(m) ?? 0) > now),
  ];

  for (let mIdx = 0; mIdx < orderedModels.length; mIdx++) {
    const model = orderedModels[mIdx];
    const hasFallback = mIdx < orderedModels.length - 1;
    const maxAttempts = hasFallback ? 2 : 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await runForModel(model, attempt);
      } catch (err) {
        lastError = err;
        const parsed = parseGeminiError(err);
        if (!parsed.retryable) {
          throw err;
        }
        if (parsed.httpStatus === 503 && hasFallback) {
          modelCooldownUntil.set(model, Date.now() + 60_000);
        }
        if (attempt < maxAttempts) {
          const baseDelay = hasFallback ? 350 : 550 * Math.pow(2, attempt - 1);
          const jitter = Math.floor(Math.random() * 150);
          await sleep(baseDelay + jitter);
        }
      }
    }
  }

  throw lastError;
}

async function createApp(): Promise<express.Express> {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'VAANIKHATA AI' });
  });

  app.post('/api/voice/transcribe', requireFirebaseAuth, async (req: Request, res: Response) => {
    try {
      const body = req.body as { audioBase64?: unknown; mimeType?: unknown; languageHint?: unknown };
      if (typeof body.audioBase64 !== 'string' || body.audioBase64.length === 0 || body.audioBase64.length > 10_000_000) {
        res.status(400).json({ error: 'Valid audio data is required.' });
        return;
      }
      const rawMime = typeof body.mimeType === 'string' ? body.mimeType.split(';')[0].trim().toLowerCase() : 'audio/webm';
      const normalizedMime = rawMime === 'audio/x-m4a' || rawMime === 'audio/m4a' ? 'audio/mp4' : rawMime;
      const mimeType = ALLOWED_AUDIO_MIMES.has(normalizedMime) ? normalizedMime : 'audio/webm';
      const languageHint = typeof body.languageHint === 'string' && body.languageHint.trim() ? body.languageHint.slice(0, 40) : 'auto';

      const ai = getAiClient();
      const response = await generateWithRetryAndFallback(
        ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
        (model) =>
          ai.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    inlineData: {
                      mimeType,
                      data: body.audioBase64 as string,
                    },
                  },
                  {
                    text:
                      `Transcribe the exact spoken words in this audio recording for a business ledger app (VAANIKHATA AI). ` +
                      `Detect the actual spoken language accurately: Tamil, Hindi, Telugu, English, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia, Assamese, Urdu, or code-mixed Indian speech (such as Tenglish, Hinglish, Tanglish). ` +
                      `Never force Telugu if the speaker actually spoke Tamil, Hindi, English, or another language. ` +
                      `Optional recognition hint (only a hint, trust the audio if different): ${languageHint}. ` +
                      `Preserve numbers as digits (e.g. 500, 200) and transcribe business/customer names accurately in the spoken script. ` +
                      `Return ONLY the plain transcribed text with no quotes, labels, or extra commentary. If silent or unintelligible, return an empty string.`,
                  },
                ],
              },
            ],
            config:
              model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : undefined,
          })
      );

      const transcript = (response.text ?? '').trim();
      res.json({ transcript });
    } catch (error) {
      console.error('Voice transcription error:', error);
      const parsed = parseGeminiError(error);
      res.status(parsed.httpStatus).json({ error: parsed.userMessage });
    }
  });

  app.post('/api/voice/interpret', requireFirebaseAuth, async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        transcript?: unknown;
        context?: unknown;
        preferredLanguage?: unknown;
        displayLanguage?: unknown;
        preferredAiLanguage?: unknown;
        voiceInputLanguage?: unknown;
        usePreferredAsDefaultAi?: unknown;
      };
      if (typeof body.transcript !== 'string' || body.transcript.trim().length === 0 || body.transcript.length > 1000) {
        res.status(400).json({ error: 'Transcript text is required (max 1000 characters).' });
        return;
      }

      const transcript = body.transcript.trim();
      const displayLanguage =
        typeof body.displayLanguage === 'string' && body.displayLanguage.trim()
          ? body.displayLanguage.slice(0, 32)
          : typeof body.preferredLanguage === 'string' && body.preferredLanguage.trim()
          ? body.preferredLanguage.slice(0, 32)
          : 'en-IN';
      const preferredAiLanguage =
        typeof body.preferredAiLanguage === 'string' && body.preferredAiLanguage.trim()
          ? body.preferredAiLanguage.slice(0, 32)
          : displayLanguage;
      const voiceInputLanguage =
        typeof body.voiceInputLanguage === 'string' && body.voiceInputLanguage.trim()
          ? body.voiceInputLanguage.slice(0, 32)
          : 'auto';
      const usePreferredAsDefaultAi =
        typeof body.usePreferredAsDefaultAi === 'boolean' ? body.usePreferredAsDefaultAi : true;
      const contextObj = typeof body.context === 'object' && body.context !== null ? body.context : {};

      const systemInstruction = `You are the intelligent multilingual voice ledger assistant for VAANIKHATA AI ("Your Business. Your Books. Your Voice.").
You fluently understand ALL major Indian languages and code-mixed speech:
- Tamil (தமிழ், e.g. "புதிய வணிகத்தை உருவாக்கு", "சித்து கணக்கில் 500 ரூபாய் சேர்", "சித்து 200 ரூபாய் கொடுத்தார்")
- Hindi (हिन्दी, e.g. "नया बिजनेस बनाओ", "सिद्धू के खाते में 500 रुपये लिखो", "सिद्धू ने 200 रुपये दिए")
- Telugu (తెలుగు, e.g. "కొత్త బిజినెస్ క్రియేట్ చేయి", "సిద్దు ఖాతా ఓపెన్ చెయ్యి", "సిద్దుకు 500 రూపాయలు బాకీ రాయి", "సిద్దు 200 రూపాయలు ఇచ్చాడు")
- English (e.g. "Create new business, name Water Plant", "Add 500 rupees stock to Siddu", "Siddu paid 200")
- Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia, Assamese, Urdu, and mixed speech (Tenglish, Hinglish, Tanglish).

Analyze the user's command and the Current Application Context, and map it to one exact structured intent:
1. CREATE_BUSINESS: User wants to add/create a new business (extract businessName, businessCategory default "Retail").
2. OPEN_BUSINESS: User wants to open an existing business from context.businesses (extract businessName).
3. LIST_BUSINESSES: User wants to view/list their businesses.
4. ADD_CUSTOMER: User wants to add a new customer to the active business (extract customerName, customerMobile optional, customerAddress optional). If no activeBusiness is selected, set intent to CLARIFY and ask which business first!
5. OPEN_CUSTOMER: User wants to open a customer's Katha account (extract customerName). If no activeBusiness, ask which business or resolve if unambiguous.
6. GET_CUSTOMER_INFO: User asks for a customer's mobile number or details (extract customerName).
7. ADD_TRANSACTION: User wants to record credit/stock ("baki", "stock", "credit", "udhar", "கடன்", "उधार", "बाकी", "అప్పు/బాకీ") or payment ("paid", "payment", "received", "கொடுத்தார்", "दिए", "ఇచ్చాడు") or general sale ("sale", "cash sale") or expense ("expense", "खर्च", "செலவு", "ఖర్చు"). Extract customerName (if customer ledger), transactionType ("credit" | "payment" | "sale" | "expense"), amount (positive number), description (short clear label).
8. GET_BALANCE: User asks for a customer's total baki / balance OR business total baki (extract customerName if asking about a customer).
9. GET_TODAY_SALES: User asks for today's sales total in active business.
10. CREATE_TABLE: User wants to create a new custom table (extract tableName default "Custom Register", columns array of column names if mentioned, optional customerName if for a customer).
11. ADD_COLUMNS: User wants to add columns to the active table or named table (extract columns array of strings).
12. ADD_ROW: User wants to add a row to the active table (extract rowValuesJson as JSON string of columnName -> value).
13. UPDATE_CELL: User wants to set/add a value to a column/cell in the active table (extract cellColumn, cellValue).
14. CALCULATE_TOTAL: User asks to calculate the total of a column or table (extract cellColumn optional).
15. NAVIGATE: User wants to go to home, dashboard, customer_index, custom_tables, transactions, reports, settings, backup, profile (extract targetScreen).
16. DELETE_CONFIRM_REQUIRED: User asks to delete a business, customer, transaction, or table. ALWAYS set needsConfirmation=true and ask confirmation in clarificationQuestion.
17. CLARIFY: Context is ambiguous (e.g., customer/business not specified or not found, or amount missing). Ask a short polite clarificationQuestion.
18. UNKNOWN: Command is unrelated or unclear.

CRITICAL LANGUAGE MATCHING & DETECTION RULES:
- Set "detectedLanguage" to the exact BCP-47 Indian locale code of the language the user ACTUALLY spoke or typed (choose from: "en-IN", "ta-IN", "hi-IN", "te-IN", "kn-IN", "ml-IN", "mr-IN", "bn-IN", "gu-IN", "pa-IN", "or-IN", "as-IN", "ur-IN", "ne-IN", "kok-IN", "mai-IN", "sa-IN", "sd-IN", "ks-IN", "doi-IN", "mni-IN").
- ALWAYS reply ("spokenResponse" and "clarificationQuestion") in the SAME language the user actually spoke/typed!
  * Example: If UI/saved preference is Hindi ("hi-IN") and user speaks Telugu ("సిద్దు ఖాతా ఓపెన్ చెయ్యి" or "కొత్త బిజినెస్ క్రియేట్ చేయి"), detectedLanguage MUST be "te-IN" and spokenResponse MUST be in Telugu! Do NOT switch spokenResponse to Hindi or English.
  * Example: If user speaks Tamil ("புதிய வணிகத்தை உருவாக்கு"), detectedLanguage MUST be "ta-IN" and spokenResponse MUST be in Tamil!
  * Example: If user speaks mixed speech (e.g., Tenglish "Siddu ki 500 rupees baki rayi" or Tanglish "Siddu ku 500 rubai katan eluthu" or Hinglish "Siddu ke khate mein 500 rupaye likho"), match that natural spoken language/preference warmly.
- Only when the input language is truly ambiguous (e.g. a single proper noun or number like "500") fall back to ${usePreferredAsDefaultAi ? preferredAiLanguage : displayLanguage}.
- Never guess or invent an amount or customer name that wasn't spoken.
- Keep spokenResponse concise (1-2 short natural sentences).`;

      const ai = getAiClient();
      const response = await generateWithRetryAndFallback(
        ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
        (model) =>
          ai.models.generateContent({
            model,
            contents:
              `User spoken command: "${transcript}"\n\n` +
              `Language Settings:\n` +
              `- App Display Language: ${displayLanguage}\n` +
              `- Preferred AI Response Language: ${preferredAiLanguage}\n` +
              `- Voice Input Language Setting: ${voiceInputLanguage}\n` +
              `- Use Preferred Language as Default Response Language: ${usePreferredAsDefaultAi}\n\n` +
              `Current Application Context:\n${JSON.stringify(contextObj, null, 2)}`,
            config: {
              systemInstruction,
              ...(model === 'gemini-4-hydrogen' ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  intent: { type: Type.STRING },
                  spokenResponse: { type: Type.STRING },
                  detectedLanguage: { type: Type.STRING },
                  needsConfirmation: { type: Type.BOOLEAN },
                  clarificationQuestion: { type: Type.STRING },
                  businessName: { type: Type.STRING },
                  businessCategory: { type: Type.STRING },
                  customerName: { type: Type.STRING },
                  customerMobile: { type: Type.STRING },
                  customerAddress: { type: Type.STRING },
                  transactionType: { type: Type.STRING },
                  amount: { type: Type.NUMBER },
                  description: { type: Type.STRING },
                  tableName: { type: Type.STRING },
                  columns: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  rowValuesJson: {
                    type: Type.STRING,
                    description: 'JSON string of columnName to value pairs if adding a row, otherwise empty string.',
                  },
                  cellColumn: { type: Type.STRING },
                  cellValue: { type: Type.STRING },
                  targetScreen: { type: Type.STRING },
                  deleteTargetType: { type: Type.STRING },
                  deleteTargetName: { type: Type.STRING },
                },
                required: ['intent', 'spokenResponse', 'detectedLanguage', 'needsConfirmation'],
              },
            },
          })
      );

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (error) {
      console.error('Voice interpretation error:', error);
      const parsed = parseGeminiError(error);
      res.status(parsed.httpStatus).json({ error: parsed.userMessage });
    }
  });

  app.post('/api/voice/tts', requireFirebaseAuth, async (req: Request, res: Response) => {
    try {
      const body = req.body as { text?: unknown; languageCode?: unknown };
      if (typeof body.text !== 'string' || body.text.trim().length === 0 || body.text.length > 500) {
        res.status(400).json({ error: 'Text is required for speech output (max 500 chars).' });
        return;
      }
      const languageCode = typeof body.languageCode === 'string' ? body.languageCode.slice(0, 32) : '';

      const ai = getAiClient();
      const response = await generateWithRetryAndFallback(['gemini-3.8-flash-lite-tts'], (model) =>
        ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: (body.text as string).trim(),
                  speechMetadata: {
                    style: languageCode
                      ? `Friendly, clear, natural business assistant speaking in locale ${languageCode}`
                      : 'Friendly, clear, helpful business assistant',
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
            },
          },
        })
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Audio synthesis returned empty payload.' });
        return;
      }
      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (error) {
      console.error('Voice TTS error:', error);
      const parsed = parseGeminiError(error);
      res.status(parsed.httpStatus).json({ error: parsed.userMessage });
    }
  });

  app.post('/api/i18n/translate', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        targetLanguage?: unknown;
        targetLanguageName?: unknown;
        dictionary?: unknown;
      };
      if (
        typeof body.targetLanguage !== 'string' ||
        typeof body.targetLanguageName !== 'string' ||
        typeof body.dictionary !== 'object' ||
        body.dictionary === null
      ) {
        res.status(400).json({ error: 'Invalid translation request.' });
        return;
      }
      const entries = Object.entries(body.dictionary as Record<string, unknown>);
      if (entries.length === 0 || entries.length > 500) {
        res.status(400).json({ error: 'Invalid dictionary payload.' });
        return;
      }
      const cleanDict: Record<string, string> = {};
      for (const [k, v] of entries) {
        if (typeof k === 'string' && typeof v === 'string' && k.length < 80 && v.length < 500) {
          cleanDict[k] = v;
        }
      }

      const ai = getAiClient();
      const response = await generateWithRetryAndFallback(
        ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
        (model) =>
          ai.models.generateContent({
            model,
            contents:
              `Translate every value of this JSON object into ${body.targetLanguageName} (${body.targetLanguage}) using its natural native script.\n` +
              `Rules:\n` +
              `1. Preserve EVERY JSON key unchanged.\n` +
              `2. Keep "VAANIKHATA AI", "VAANIKHATA Voice AI", "CSV", "UPI", "OTP", "JSON", "Google", "GSTIN", "₹" intact.\n` +
              `3. Preserve ALL mustache placeholders EXACTLY like {{name}}, {{count}}, {{page}}, {{amount}}, {{email}}, {{phone}}, {{language}}, {{business}}, {{table}}, {{column}}, {{total}}, {{cols}}, {{date}}, {{businesses}}, {{customers}}, {{transactions}}, {{type}}, {{text}}, {{example}}, {{baki}}, {{mobile}}.\n` +
              `4. Return ONLY a valid JSON object mapping the exact same keys to their translations.\n\n` +
              JSON.stringify(cleanDict),
            config: {
              ...(model === 'gemini-4-hydrogen' ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
              responseMimeType: 'application/json',
            },
          })
      );

      const rawText = (response.text ?? '{}').trim();
      const translations = JSON.parse(rawText) as Record<string, string>;
      res.json({ translations });
    } catch (error) {
      console.error('UI translation error:', error);
      const parsed = parseGeminiError(error);
      res.status(parsed.httpStatus).json({ error: parsed.userMessage });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const port = Number(process.env.PORT) || 3000;
createApp()
  .then((app) => {
    app.listen(port, '0.0.0.0', () => {
      console.log(`VAANIKHATA AI server listening on http://0.0.0.0:${port}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start VAANIKHATA AI server:', err);
    process.exit(1);
  });
