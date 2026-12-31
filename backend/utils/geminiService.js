const { GoogleGenAI } = require('@google/genai');
const SystemSetting = require('../models/SystemSetting');

const FALLBACK_MODEL = 'gemini-helium';

let cachedClient = null;
let cachedKey = null;
let cachedConfig = null;
let cachedConfigAt = 0;
const CONFIG_TTL_MS = 15000;

function invalidateAiConfigCache() {
  cachedConfig = null;
  cachedConfigAt = 0;
}

function getEnvConfig() {
  const enabledStr = String(process.env.ENABLE_GEMINI_AI || '').trim().toLowerCase();
  const enableGeminiAi = enabledStr === 'true' || enabledStr === '1';
  const rawKey = (process.env.GEMINI_API_KEY || '').trim();
  const geminiApiKey = rawKey && !rawKey.startsWith('PASTE_YOUR_') ? rawKey : '';
  const geminiModel = (process.env.GEMINI_MODEL || FALLBACK_MODEL).trim() || FALLBACK_MODEL;
  return { enableGeminiAi, geminiApiKey, geminiModel, source: 'env' };
}

async function getEffectiveAiConfig() {
  if (cachedConfig && Date.now() - cachedConfigAt < CONFIG_TTL_MS) {
    return cachedConfig;
  }
  const envCfg = getEnvConfig();
  try {
    const doc = await SystemSetting.findOne({ key: 'ai_config' }).lean();
    if (doc) {
      const dbKey = (doc.geminiApiKey || '').trim();
      cachedConfig = {
        enableGeminiAi: Boolean(doc.enableGeminiAi),
        geminiApiKey: dbKey || envCfg.geminiApiKey,
        geminiModel: (doc.geminiModel || envCfg.geminiModel || FALLBACK_MODEL).trim(),
        source: 'database',
      };
      cachedConfigAt = Date.now();
      return cachedConfig;
    }
  } catch (err) {
    // Fall back silently to env config if DB isn't ready
  }
  cachedConfig = envCfg;
  cachedConfigAt = Date.now();
  return cachedConfig;
}

function isGeminiConfigured() {
  const cfg = cachedConfig || getEnvConfig();
  return Boolean(cfg.enableGeminiAi && cfg.geminiApiKey && cfg.geminiApiKey.trim().length > 0);
}

async function getActiveClientAndModel() {
  const cfg = await getEffectiveAiConfig();
  if (!cfg.enableGeminiAi || !cfg.geminiApiKey || cfg.geminiApiKey.trim().length === 0) {
    return null;
  }
  if (!cachedClient || cachedKey !== cfg.geminiApiKey) {
    cachedClient = new GoogleGenAI({ apiKey: cfg.geminiApiKey });
    cachedKey = cfg.geminiApiKey;
  }
  return { ai: cachedClient, model: cfg.geminiModel || FALLBACK_MODEL };
}

function parseDataUrl(imageStr) {
  if (!imageStr || typeof imageStr !== 'string') return null;
  const match = imageStr.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    return { mime_type: match[1], data: match[2] };
  }
  return null;
}

function safeParseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    try {
      return JSON.parse(cleaned);
    } catch (_) {
      return null;
    }
  }
}

async function gradeClaimAnswersWithGemini(itemContext, qaItems) {
  const active = await getActiveClientAndModel();
  if (!active || !Array.isArray(qaItems) || qaItems.length === 0) return null;

  try {
    const prompt = [
      'You are an impartial Lost & Found ownership verification grader for a university recovery system.',
      'Compare each claimant answer against the reporter\'s expected answer.',
      'Be fair to natural paraphrasing, synonyms, minor typos, and concise answers, but score strictly (0.0 to 0.3) if the answer is vague, generic, or contradicts the expected detail.',
      `Item context: ${itemContext || 'Campus lost/found item'}`,
      'Questions to grade:',
      JSON.stringify(
        qaItems.map((q) => ({
          id: q.id,
          question: q.question,
          expectedAnswer: q.expectedAnswerText || (q.expectedKeywords || []).join(', '),
          claimantAnswer: q.answer || '',
        }))
      ),
    ].join('\n\n');

    const interaction = await active.ai.interactions.create({
      model: active.model,
      store: false,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            scores: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  score: { type: 'number', description: 'Confidence score between 0 and 1' },
                  reason: { type: 'string' },
                },
                required: ['id', 'score'],
              },
            },
          },
          required: ['scores'],
        },
      },
    });

    const parsed = safeParseJson(interaction.output_text);
    if (!parsed || !Array.isArray(parsed.scores)) return null;
    return { scores: parsed.scores, provider: 'gemini', model: active.model };
  } catch (err) {
    console.warn('Gemini claim grading fallback:', err.message);
    return null;
  }
}

async function scoreItemMatchWithGemini(itemA, itemB) {
  const active = await getActiveClientAndModel();
  if (!active) return null;

  try {
    const parts = [
      {
        type: 'text',
        text: [
          'You are an AI Lost & Found matcher. Compare Item A and Item B and estimate the probability (0.0 to 1.0) that they refer to the exact same physical item.',
          `Item A (${itemA.type}): title="${itemA.title}", category="${itemA.category}", color="${itemA.color || ''}", brand="${itemA.brand || ''}", location="${itemA.location}", city="${itemA.city || ''}", description="${itemA.description}"`,
          `Item B (${itemB.type}): title="${itemB.title}", category="${itemB.category}", color="${itemB.color || ''}", brand="${itemB.brand || ''}", location="${itemB.location}", city="${itemB.city || ''}", description="${itemB.description}"`,
          'Return JSON with similarityScore (0..1), visualScore (0..1), textScore (0..1), and a brief reason.',
        ].join('\n'),
      },
    ];

    const imgA = parseDataUrl(itemA.images?.[0]);
    const imgB = parseDataUrl(itemB.images?.[0]);
    if (imgA) parts.push({ type: 'image', data: imgA.data, mime_type: imgA.mime_type });
    if (imgB) parts.push({ type: 'image', data: imgB.data, mime_type: imgB.mime_type });

    const interaction = await active.ai.interactions.create({
      model: active.model,
      store: false,
      input: parts,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            similarityScore: { type: 'number' },
            visualScore: { type: 'number' },
            textScore: { type: 'number' },
            reason: { type: 'string' },
          },
          required: ['similarityScore'],
        },
      },
    });

    const parsed = safeParseJson(interaction.output_text);
    if (!parsed || typeof parsed.similarityScore !== 'number') return null;

    return {
      similarityScore: Math.max(0, Math.min(1, Number(parsed.similarityScore.toFixed(4)))),
      visualScore: Math.max(0, Math.min(1, Number((parsed.visualScore ?? parsed.similarityScore).toFixed(4)))),
      textScore: Math.max(0, Math.min(1, Number((parsed.textScore ?? parsed.similarityScore).toFixed(4)))),
      reason: parsed.reason || '',
      provider: 'gemini',
    };
  } catch (err) {
    console.warn('Gemini item match fallback:', err.message);
    return null;
  }
}

async function analyzeImageForVisualSearch(base64Image) {
  const active = await getActiveClientAndModel();
  if (!active) return null;

  const img = parseDataUrl(base64Image);
  if (!img) return null;

  try {
    const interaction = await active.ai.interactions.create({
      model: active.model,
      store: false,
      input: [
        {
          type: 'text',
          text: 'Identify the main lost/found object in this image. Return JSON with category (Electronics, Wallets/Bags, Keys, ID/Documents, Clothing, or Other), color, brand (if visible), and 8-12 concise lowercase search keywords.',
        },
        {
          type: 'image',
          data: img.data,
          mime_type: img.mime_type,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            category: { type: 'string' },
            color: { type: 'string' },
            brand: { type: 'string' },
            keywords: { type: 'array', items: { type: 'string' } },
          },
          required: ['keywords'],
        },
      },
    });

    return safeParseJson(interaction.output_text);
  } catch (err) {
    console.warn('Gemini visual search fallback:', err.message);
    return null;
  }
}

module.exports = {
  isGeminiConfigured,
  getEffectiveAiConfig,
  invalidateAiConfigCache,
  gradeClaimAnswersWithGemini,
  scoreItemMatchWithGemini,
  analyzeImageForVisualSearch,
};
