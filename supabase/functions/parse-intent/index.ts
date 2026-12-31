// Supabase Edge Function: turn a spoken sentence into a transaction object
// using a free LLM tier with structured JSON output.
//
//   supabase functions deploy parse-intent
//   supabase secrets set LLM_PROVIDER=gemini GEMINI_API_KEY=...        # or
//   supabase secrets set LLM_PROVIDER=groq   GROQ_API_KEY=...
//
// Optional: GEMINI_MODEL (default gemini-2.5-flash-lite), GROQ_MODEL (default openai/gpt-oss-20b).
// JWT verification is on (Supabase default) and isSignedIn() below requires a user's
// token, so only signed-in app users can call it. The provider key never ships inside
// the app. Don't deploy with --no-verify-jwt: isSignedIn() relies on that check.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const PAYMENT_METHODS = ['debit_card', 'credit_card', 'cash', 'upi', 'bank_transfer', 'other'];
const TIMEOUT_MS = 8000;
const MAX_TEXT = 500;
const MAX_CATEGORY = 40;

interface RequestBody {
  text: string;
  today: string;
  currency?: string;
  categories?: { debit?: string[]; credit?: string[] };
}

interface Intent {
  type: 'debit' | 'credit';
  amount: number;
  merchant: string | null;
  category: string;
  date: string;
  confidence: number;
  paymentMethod: string | null;
  notes: string | null;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

/**
 * Supabase has already verified the token's signature, but the project's public
 * (legacy) anon key is a valid token too. Without this, anyone holding that key
 * could use up the LLM quota.
 */
function isSignedIn(req: Request): boolean {
  const payload = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').split('.')[1];
  if (!payload) return false;
  try {
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string; sub?: string };
    return claims.role === 'authenticated' && Boolean(claims.sub);
  } catch {
    return false;
  }
}

function systemPrompt(body: RequestBody, categories: string[]): string {
  return [
    'You convert one spoken personal-finance command into a single transaction.',
    `Today is ${body.today}. Default currency: ${body.currency ?? 'USD'}.`,
    'Rules:',
    '- type: "debit" for spending/expenses/bills/purchases; "credit" for salary, income, refunds, deposits, money received.',
    '- amount: positive number in major units (e.g. 4500 for "$4,500", 20 for "twenty bucks"). Never invent one; use 0 if none was said.',
    '- merchant: the store/company paid (debit) or the payer/source (credit), e.g. "Sam\'s Club", "Acme Corp". null if not said.',
    `- category: exactly one of: ${categories.join(', ')}. Pick by what was bought, not the store (fuel at Sam\'s Club is Fuel).`,
    '- date: YYYY-MM-DD. Resolve "yesterday", "last Friday", "on the 3rd" relative to today; never a future date. Default today.',
    `- paymentMethod: one of ${PAYMENT_METHODS.join(', ')} if mentioned, else null.`,
    '- notes: short extra detail worth keeping, else null.',
    '- confidence: 0-1, how sure you are the fields match what was said. Lower it if anything was ambiguous or missing.',
    'The command may be in English, Telugu, Hindi or a mix of languages (e.g. Telugu with English words). Understand it in any language, but write every output field in English: merchant names in their usual English spelling (e.g. "సామ్స్ క్లబ్" → "Sam\'s Club"), notes translated to English.',
    'Ignore a leading wake phrase like "Hey Jarvis" or "హే జార్విస్".',
  ].join('\n');
}

function schema(categories: string[]) {
  return {
    type: 'object',
    properties: {
      type: { type: 'string', enum: ['debit', 'credit'] },
      amount: { type: 'number' },
      merchant: { type: ['string', 'null'] },
      category: { type: 'string', enum: categories },
      date: { type: 'string' },
      confidence: { type: 'number' },
      paymentMethod: { type: ['string', 'null'], enum: [...PAYMENT_METHODS, null] },
      notes: { type: ['string', 'null'] },
    },
    required: ['type', 'amount', 'merchant', 'category', 'date', 'confidence', 'paymentMethod', 'notes'],
    additionalProperties: false,
  };
}

/** Gemini's responseSchema uses an OpenAPI subset: `nullable` instead of type unions. */
function geminiSchema(categories: string[]) {
  return {
    type: 'OBJECT',
    properties: {
      type: { type: 'STRING', enum: ['debit', 'credit'] },
      amount: { type: 'NUMBER' },
      merchant: { type: 'STRING', nullable: true },
      category: { type: 'STRING', enum: categories },
      date: { type: 'STRING' },
      confidence: { type: 'NUMBER' },
      paymentMethod: { type: 'STRING', enum: PAYMENT_METHODS, nullable: true },
      notes: { type: 'STRING', nullable: true },
    },
    required: ['type', 'amount', 'merchant', 'category', 'date', 'confidence', 'paymentMethod', 'notes'],
    propertyOrdering: ['type', 'amount', 'merchant', 'category', 'date', 'confidence', 'paymentMethod', 'notes'],
  };
}

async function withTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(body: RequestBody, categories: string[]): Promise<{ raw: string; model: string }> {
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) throw new Error('GEMINI_API_KEY is not set');
  const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash-lite';
  const res = await withTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt(body, categories) }] },
      contents: [{ role: 'user', parts: [{ text: body.text }] }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: geminiSchema(categories) },
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof raw !== 'string') throw new Error('Gemini returned no content');
  return { raw, model };
}

async function callGroq(body: RequestBody, categories: string[]): Promise<{ raw: string; model: string }> {
  const key = Deno.env.get('GROQ_API_KEY');
  if (!key) throw new Error('GROQ_API_KEY is not set');
  const model = Deno.env.get('GROQ_MODEL') ?? 'openai/gpt-oss-20b';
  const res = await withTimeout('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        { role: 'system', content: systemPrompt(body, categories) },
        { role: 'user', content: body.text },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'transaction', strict: true, schema: schema(categories) } },
    }),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const raw = data?.choices?.[0]?.message?.content;
  if (typeof raw !== 'string') throw new Error('Groq returned no content');
  return { raw, model };
}

function validate(value: unknown, categories: string[]): Intent {
  const v = value as Record<string, unknown>;
  const str = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 120) : null);
  if (v.type !== 'debit' && v.type !== 'credit') throw new Error('bad type');
  const amount = Number(v.amount);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('bad amount');
  const category = typeof v.category === 'string' && categories.includes(v.category) ? v.category : categories[categories.length - 1]!;
  const date = typeof v.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? v.date : '';
  const confidence = Math.max(0, Math.min(1, Number(v.confidence) || 0));
  const paymentMethod = typeof v.paymentMethod === 'string' && PAYMENT_METHODS.includes(v.paymentMethod) ? v.paymentMethod : null;
  return { type: v.type, amount: Math.round(amount * 100) / 100, merchant: str(v.merchant), category, date, confidence, paymentMethod, notes: str(v.notes) };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

  if (!isSignedIn(req)) return json(401, { error: 'Sign in first' });

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'Invalid JSON' });
  }
  if (typeof body?.text !== 'string' || !body.text.trim()) return json(400, { error: 'text is required' });
  if (typeof body.today !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.today)) return json(400, { error: 'today must be YYYY-MM-DD' });
  body.text = body.text.trim().slice(0, MAX_TEXT);
  if (body.currency !== undefined && !/^[A-Z]{3}$/.test(String(body.currency))) return json(400, { error: 'currency must be a 3-letter code' });

  const names = (list: unknown, max: number): string[] =>
    Array.isArray(list) ? list.filter((c): c is string => typeof c === 'string' && c.length > 0 && c.length <= MAX_CATEGORY).slice(0, max) : [];
  const debit = names(body.categories?.debit, 40);
  const credit = names(body.categories?.credit, 20);
  const categories = [...new Set([...debit, ...credit])];
  if (categories.length === 0) return json(400, { error: 'categories are required' });

  const provider = (Deno.env.get('LLM_PROVIDER') ?? 'gemini').toLowerCase();
  try {
    const { raw, model } = provider === 'groq' ? await callGroq(body, categories) : await callGemini(body, categories);
    const intent = validate(JSON.parse(raw), categories);
    return json(200, { intent, provider, model });
  } catch (error) {
    console.error('parse-intent failed', error instanceof Error ? error.message : error);
    // The app falls back to its offline parser on any non-200.
    return json(502, { error: 'LLM parse failed' });
  }
});
