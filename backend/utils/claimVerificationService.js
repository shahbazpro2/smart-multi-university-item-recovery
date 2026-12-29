/**
 * AI Claim Verification & Multi-Candidate Semantic Matcher
 * - Uses reporter-defined customQuestions (multiple Q&A pairs) when provided,
 *   plus dynamic fallback questions from item attributes & privateDetails.
 * - Matches multiple users' answers using fuzzy token + synonym + bigram similarity
 *   and ranks all candidates to identify the best possible authentic owner/finder.
 */

const { gradeClaimAnswersWithGemini } = require('./geminiService');

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'have', 'has', 'was',
  'were', 'are', 'been', 'near', 'around', 'very', 'some', 'into', 'onto',
  'over', 'under', 'about', 'there', 'their', 'your', 'item', 'found', 'lost',
  'its', 'it', 'is', 'in', 'on', 'at', 'of', 'to', 'my', 'mine', 'a', 'an',
]);

// Lightweight semantic synonym groups so AI matching handles paraphrased answers
const SYNONYM_GROUPS = [
  ['black', 'dark', 'charcoal', 'jet'],
  ['blue', 'navy', 'cobalt', 'azure', 'cyan'],
  ['grey', 'gray', 'silver', 'metallic'],
  ['red', 'maroon', 'crimson', 'burgundy'],
  ['green', 'olive', 'emerald', 'mint'],
  ['white', 'cream', 'ivory', 'beige'],
  ['brown', 'tan', 'leather', 'khaki'],
  ['laptop', 'notebook', 'macbook', 'thinkpad', 'computer', 'pc'],
  ['phone', 'mobile', 'smartphone', 'iphone', 'android', 'cell'],
  ['bag', 'backpack', 'rucksack', 'handbag', 'pouch', 'satchel'],
  ['wallet', 'purse', 'cardholder'],
  ['cracked', 'broken', 'scratched', 'damaged', 'chipped', 'dented'],
  ['sticker', 'decal', 'logo', 'label', 'badge'],
  ['library', 'lib', 'reading'],
  ['cafeteria', 'cafe', 'canteen', 'mess', 'food'],
  ['lab', 'laboratory', 'computerlab'],
  ['parking', 'lot', 'garage'],
];

const WORD_TO_CANONICAL = {};
for (const group of SYNONYM_GROUPS) {
  const canonical = group[0];
  for (const w of group) WORD_TO_CANONICAL[w] = canonical;
}

function normalizeWord(w) {
  let s = w.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (s.length > 4 && s.endsWith('s') && !s.endsWith('ss')) s = s.slice(0, -1);
  return WORD_TO_CANONICAL[s] || s;
}

function tokenize(text) {
  if (!text) return [];
  return Array.from(
    new Set(
      String(text)
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length >= 2 && !STOP_WORDS.has(w))
        .map(normalizeWord)
    )
  );
}

function bigrams(text) {
  const clean = String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const set = new Set();
  for (let i = 0; i < clean.length - 1; i++) {
    set.add(clean.slice(i, i + 2));
  }
  return set;
}

// Levenshtein distance for typo tolerance (e.g. "thnkpad" vs "thinkpad")
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

function generateHandoverPin() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/**
 * Build verification questions for an item:
 * 1. If the reporter added customQuestions (multiple custom Q&As), use ALL of them first!
 * 2. Otherwise fall back to dynamically generated questions from item attributes & privateDetails.
 */
function generateVerificationQuestions(item) {
  const custom = Array.isArray(item.customQuestions)
    ? item.customQuestions.filter(q => q.question && q.expectedAnswer)
    : [];

  if (custom.length > 0) {
    return custom.map((q, idx) => ({
      id: `q_custom_${idx + 1}`,
      question: String(q.question).trim(),
      hint: 'Custom verification question set by the reporter. Be specific and accurate.',
      expectedKeywords: tokenize(q.expectedAnswer),
      expectedAnswerText: String(q.expectedAnswer).trim(),
      answer: '',
      score: 0,
    }));
  }

  // Fallback dynamic questions when reporter didn't add custom Q&As
  const titleTokens = tokenize(item.title);
  const descTokens = tokenize(item.description);
  const privateTokens = tokenize(item.privateDetails);
  const locTokens = tokenize(item.location);

  const questions = [
    {
      id: 'q_location',
      question: 'Where on campus did this item get lost/found (building, room, or area)?',
      hint: 'Be specific about the campus zone or room.',
      expectedKeywords: locTokens.length ? locTokens : ['campus'],
      expectedAnswerText: item.location || '',
      answer: '',
      score: 0,
    },
  ];

  if (privateTokens.length > 0) {
    questions.push({
      id: 'q_private',
      question: 'What hidden or private identifying detail proves authenticity (e.g., wallpaper, inside contents, engraving, or mark)?',
      hint: 'This detail is hidden from the public listing.',
      expectedKeywords: privateTokens,
      expectedAnswerText: item.privateDetails,
      answer: '',
      score: 0,
    });
  }

  questions.push({
    id: 'q_details',
    question: `Describe specific visual details of this ${item.category || 'item'} (color, brand, model, or markings).`,
    hint: 'Mention color, brand/model, stickers, or accessories.',
    expectedKeywords: Array.from(new Set([...titleTokens, ...descTokens, ...privateTokens])),
    expectedAnswerText: `${item.title} — ${item.description}`,
    answer: '',
    score: 0,
  });

  return questions;
}

/**
 * Compute AI semantic similarity (0.00 - 1.00) between a single user's answer and expected answer/keywords.
 */
function scoreSingleAnswer(answerText, expectedKeywords, expectedAnswerText = '') {
  const ansClean = String(answerText || '').trim();
  const ansTokens = tokenize(ansClean);
  const expTokens = (expectedKeywords || []).map(normalizeWord).filter(Boolean);

  if (!ansClean || ansTokens.length === 0) return 0;
  if (expTokens.length === 0) return 0.5;

  // Exact full-string match bonus
  if (expectedAnswerText && ansClean.toLowerCase() === expectedAnswerText.trim().toLowerCase()) {
    return 1;
  }

  // 1. Semantic + fuzzy token recall
  let matched = 0;
  for (const exp of expTokens) {
    if (ansTokens.includes(exp)) {
      matched += 1;
    } else if (
      ansTokens.some(t => {
        if (exp.length >= 4 && t.length >= 4 && (t.startsWith(exp.slice(0, 4)) || exp.startsWith(t.slice(0, 4)))) {
          return true;
        }
        return exp.length >= 4 && levenshtein(exp, t) <= (exp.length >= 7 ? 2 : 1);
      })
    ) {
      matched += 0.8;
    }
  }
  const denominator = Math.max(1, Math.min(expTokens.length, 4));
  const tokenScore = Math.min(1, matched / denominator);

  // 2. Character bigram Dice similarity (rewards matching phrases & numbers)
  let bigramScore = 0;
  if (expectedAnswerText) {
    const bgA = bigrams(ansClean);
    const bgB = bigrams(expectedAnswerText);
    if (bgA.size > 0 && bgB.size > 0) {
      let inter = 0;
      for (const b of bgA) if (bgB.has(b)) inter += 1;
      bigramScore = (2 * inter) / (bgA.size + bgB.size);
    }
  }

  const combined = expectedAnswerText
    ? tokenScore * 0.72 + bigramScore * 0.28
    : tokenScore;

  return Math.min(1, Number(combined.toFixed(4)));
}

async function evaluateClaimAnswers(questions, submittedAnswers, itemContext = '') {
  const answerMap = {};
  for (const a of submittedAnswers || []) {
    answerMap[a.id] = String(a.answer || '').trim();
  }

  const prepared = questions.map((q) => {
    const qObj = q.toObject ? q.toObject() : { ...q };
    return {
      ...qObj,
      answer: answerMap[qObj.id] || '',
    };
  });

  // 1. Try Gemini AI Studio semantic grading first (when GEMINI_API_KEY is configured)
  const geminiResult = await gradeClaimAnswersWithGemini(itemContext, prepared);
  const geminiScoreMap = {};
  if (geminiResult?.scores) {
    for (const s of geminiResult.scores) {
      if (s.id && typeof s.score === 'number') {
        geminiScoreMap[s.id] = Math.max(0, Math.min(1, Number(s.score.toFixed(4))));
      }
    }
  }

  let totalScore = 0;
  const scoredQuestions = prepared.map((qObj) => {
    const qScore =
      typeof geminiScoreMap[qObj.id] === 'number'
        ? geminiScoreMap[qObj.id]
        : scoreSingleAnswer(qObj.answer, qObj.expectedKeywords, qObj.expectedAnswerText || '');
    totalScore += qScore;
    return {
      ...qObj,
      score: qScore,
    };
  });

  const verificationScore = questions.length
    ? Number((totalScore / questions.length).toFixed(4))
    : 0;

  let decision = 'rejected';
  if (verificationScore >= 0.65) decision = 'approved';
  else if (verificationScore >= 0.40) decision = 'under_review';

  return {
    scoredQuestions,
    verificationScore,
    decision,
    aiProvider: geminiResult ? 'gemini' : 'local',
  };
}

module.exports = {
  generateVerificationQuestions,
  evaluateClaimAnswers,
  generateHandoverPin,
};
