const Item = require('../models/Item');
const MatchResult = require('../models/MatchResult');
const SavedSearch = require('../models/SavedSearch');
const { createNotification } = require('./notificationService');
const {
  getEffectiveAiConfig,
  scoreItemMatchWithGemini,
  analyzeImageForVisualSearch,
} = require('./geminiService');

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'have', 'has', 'was',
  'were', 'are', 'been', 'near', 'around', 'lost', 'found', 'item', 'very',
  'some', 'into', 'onto', 'over', 'under', 'about', 'there', 'their', 'your',
  'color', 'colour', 'model', 'please', 'contact', 'campus', 'university',
]);

function extractImageFeatureVector(base64Image) {
  if (!base64Image || typeof base64Image !== 'string') return null;
  try {
    const commaIdx = base64Image.indexOf(',');
    const rawBase64 = commaIdx !== -1 ? base64Image.slice(commaIdx + 1) : base64Image;
    if (!rawBase64 || rawBase64.length < 32) return null;

    const buf = Buffer.from(rawBase64, 'base64');
    if (!buf || buf.length < 24) return null;

    const vec = new Array(64).fill(0);
    const len = buf.length;

    for (let i = 0; i < len; i++) {
      vec[buf[i] >> 3] += 1;
    }

    const segSize = Math.max(1, Math.floor(len / 32));
    for (let s = 0; s < 32; s++) {
      const start = s * segSize;
      const end = Math.min(len, start + segSize);
      let diffSum = 0;
      for (let i = start + 1; i < end; i++) {
        diffSum += Math.abs(buf[i] - buf[i - 1]);
      }
      vec[32 + s] = diffSum / Math.max(1, end - start);
    }

    let normSq = 0;
    for (let i = 0; i < vec.length; i++) normSq += vec[i] * vec[i];
    const norm = Math.sqrt(normSq);
    if (!norm || !Number.isFinite(norm)) return null;

    return vec.map(v => Number((v / norm).toFixed(6)));
  } catch (err) {
    console.error('Feature extraction failed:', err.message);
    return null;
  }
}

function extractTextTokens(item) {
  const combined = `${item.title || ''} ${item.description || ''} ${item.category || ''} ${item.location || ''}`;
  const words = combined
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOP_WORDS.has(w));
  return Array.from(new Set(words));
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (!denom) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

/**
 * Returns transparent component breakdown: { textScore, categoryScore, locationScore, combinedText }
 */
function computeBreakdown(itemA, itemB) {
  const tokensA = new Set(itemA.textTokens?.length ? itemA.textTokens : extractTextTokens(itemA));
  const tokensB = new Set(itemB.textTokens?.length ? itemB.textTokens : extractTextTokens(itemB));

  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) {
      overlap += 1;
    } else {
      for (const tb of tokensB) {
        if (t.length >= 4 && tb.length >= 4 && (t.startsWith(tb.slice(0, 4)) || tb.startsWith(t.slice(0, 4)))) {
          overlap += 0.5;
          break;
        }
      }
    }
  }

  const union = new Set([...tokensA, ...tokensB]).size || 1;
  const keywordScore = Math.min(1, overlap / Math.min(tokensA.size || 1, tokensB.size || 1) * 0.65 + (overlap / union) * 0.35);

  const categoryScore = (itemA.category || '').toLowerCase() === (itemB.category || '').toLowerCase() ? 1 : 0;

  const locA = (itemA.location || '').toLowerCase();
  const locB = (itemB.location || '').toLowerCase();
  let locationScore = 0;
  if (locA && locB) {
    if (locA === locB || locA.includes(locB) || locB.includes(locA)) locationScore = 1;
    else {
      const wordsA = locA.split(/\s+/).filter(w => w.length > 2);
      const hits = wordsA.filter(w => locB.includes(w)).length;
      locationScore = wordsA.length ? Math.min(1, hits / wordsA.length) : 0;
    }
  }

  const combinedText = Math.min(1, Number((keywordScore * 0.6 + categoryScore * 0.25 + locationScore * 0.15).toFixed(4)));
  return {
    textScore: Number(keywordScore.toFixed(4)),
    categoryScore,
    locationScore: Number(locationScore.toFixed(4)),
    combinedText,
  };
}

/**
 * Run AI similarity matching for a newly submitted item (supports cross-university matching).
 */
async function runMatchingForItem(item, { threshold = 0.35, crossUniversity = false } = {}) {
  try {
    if (item.type === 'registered') return [];
    const oppositeType = item.type === 'lost' ? 'found' : 'lost';

    const query = {
      type: oppositeType,
      status: { $in: ['active', 'matched'] },
      user: { $ne: item.user },
    };
    if (!crossUniversity && item.universityId) {
      query.universityId = item.universityId;
    }

    const candidates = await Item.find(query);
    const createdMatches = [];
    let geminiCallsUsed = 0;
    const aiCfg = await getEffectiveAiConfig();
    const useGemini = Boolean(aiCfg.enableGeminiAi && aiCfg.geminiApiKey && aiCfg.geminiApiKey.length > 10);

    for (const candidate of candidates) {
      const hasBothVectors =
        Array.isArray(item.featureVector) && item.featureVector.length > 0 &&
        Array.isArray(candidate.featureVector) && candidate.featureVector.length > 0;

      let visualScore = hasBothVectors
        ? Number(cosineSimilarity(item.featureVector, candidate.featureVector).toFixed(4))
        : 0;
      const breakdown = computeBreakdown(item, candidate);
      let textScore = breakdown.textScore;
      const { categoryScore, locationScore, combinedText } = breakdown;

      let similarityScore;
      let matchType;
      if (hasBothVectors) {
        similarityScore = Number((visualScore * 0.55 + combinedText * 0.45).toFixed(4));
        matchType = visualScore >= 0.75 ? 'visual' : 'hybrid';
      } else {
        similarityScore = combinedText;
        matchType = 'text';
      }

      // Refine promising candidates with Gemini AI Studio (capped at 5 per item to respect free-tier RPM)
      if (useGemini && geminiCallsUsed < 5 && (categoryScore === 1 || similarityScore >= 0.2)) {
        geminiCallsUsed += 1;
        const gem = await scoreItemMatchWithGemini(item, candidate);
        if (gem) {
          similarityScore = gem.similarityScore;
          visualScore = gem.visualScore;
          textScore = gem.textScore;
          matchType = 'hybrid';
        }
      }

      if (similarityScore >= threshold) {
        const lostItem = item.type === 'lost' ? item : candidate;
        const foundItem = item.type === 'found' ? item : candidate;

        const match = await MatchResult.findOneAndUpdate(
          { lostItemId: lostItem._id, foundItemId: foundItem._id },
          {
            similarityScore,
            visualScore,
            textScore,
            categoryScore,
            locationScore,
            matchType,
            matchStatus: 'pending',
          },
          { upsert: true, new: true }
        );

        createdMatches.push(match);
        const pct = Math.round(similarityScore * 100);

        await createNotification({
          userId: lostItem.user,
          notificationType: 'match',
          title: `AI Match Found (${pct}%)`,
          message: `Found item "${foundItem.title}" matches your lost "${lostItem.title}" (${pct}% confidence).`,
          relatedEntityId: match._id,
          relatedEntityType: 'match',
        });

        await createNotification({
          userId: foundItem.user,
          notificationType: 'match',
          title: `Match Detected (${pct}%)`,
          message: `Your found item "${foundItem.title}" matches a lost report for "${lostItem.title}".`,
          relatedEntityId: match._id,
          relatedEntityType: 'match',
        });
      }
    }

    // Trigger Saved Search Alerts
    await notifySavedSearches(item);

    return createdMatches;
  } catch (err) {
    console.error('AI Matching Engine error:', err.message);
    return [];
  }
}

/**
 * Notify users whose Saved Searches match a newly reported item.
 */
async function notifySavedSearches(item) {
  try {
    const searches = await SavedSearch.find({ userId: { $ne: item.user } });
    const hay = `${item.title} ${item.description} ${item.category} ${item.location}`.toLowerCase();

    for (const s of searches) {
      if (s.type && s.type !== item.type) continue;
      if (s.category && s.category !== 'All' && s.category !== item.category) continue;
      if (!s.crossUniversity && s.universityId && String(s.universityId) !== String(item.universityId)) continue;
      if (s.location && !item.location.toLowerCase().includes(s.location.toLowerCase())) continue;

      const kw = (s.keyword || '').trim().toLowerCase();
      if (kw && hay.includes(kw)) {
        await createNotification({
          userId: s.userId,
          notificationType: 'match',
          title: `Saved Search Alert: "${s.keyword}"`,
          message: `A new ${item.type} item "${item.title}" at ${item.location} matches your saved search.`,
          relatedEntityId: item._id,
          relatedEntityType: 'item',
        });
      }
    }
  } catch (err) {
    console.error('SavedSearch alert error:', err.message);
  }
}

/**
 * Visual Search ("Search by Photo"):
 * Uses Gemini Vision (when GEMINI_API_KEY is configured) to recognize object/brand/color/keywords,
 * combined with local vector similarity as a fast fallback.
 */
async function visualSearchItems(base64Image, baseFilter = {}) {
  const queryVec = extractImageFeatureVector(base64Image);
  const geminiVision = await analyzeImageForVisualSearch(base64Image);

  if (!queryVec && !geminiVision) return [];

  const candidates = await Item.find(baseFilter)
    .populate('user', 'name role profileImage')
    .populate('universityId', 'name city')
    .lean();

  const visionKeywords = (geminiVision?.keywords || []).map(k => String(k).toLowerCase());
  const visionCat = (geminiVision?.category || '').toLowerCase();
  const visionColor = (geminiVision?.color || '').toLowerCase();
  const visionBrand = (geminiVision?.brand || '').toLowerCase();

  return candidates
    .map(item => {
      const vecSim =
        queryVec && Array.isArray(item.featureVector) && item.featureVector.length > 0
          ? cosineSimilarity(queryVec, item.featureVector)
          : 0;

      let semSim = 0;
      if (geminiVision) {
        const hay = `${item.title || ''} ${item.description || ''} ${item.category || ''} ${item.color || ''} ${item.brand || ''}`.toLowerCase();
        let hits = 0;
        for (const kw of visionKeywords) {
          if (kw.length >= 2 && hay.includes(kw)) hits += 1;
        }
        const kwScore = visionKeywords.length ? Math.min(1, hits / Math.min(visionKeywords.length, 4)) : 0;
        const catBonus = visionCat && (item.category || '').toLowerCase() === visionCat ? 0.25 : 0;
        const colorBonus = visionColor && hay.includes(visionColor) ? 0.15 : 0;
        const brandBonus = visionBrand && hay.includes(visionBrand) ? 0.2 : 0;
        semSim = Math.min(1, kwScore * 0.65 + catBonus + colorBonus + brandBonus);
      }

      const finalScore = geminiVision
        ? Number(Math.max(semSim, semSim * 0.75 + vecSim * 0.25).toFixed(4))
        : Number(vecSim.toFixed(4));

      return {
        ...item,
        privateDetails: undefined,
        visualSimilarity: finalScore,
      };
    })
    .filter(item => item.visualSimilarity >= 0.30)
    .sort((a, b) => b.visualSimilarity - a.visualSimilarity)
    .slice(0, 20);
}

module.exports = {
  extractImageFeatureVector,
  extractTextTokens,
  cosineSimilarity,
  runMatchingForItem,
  visualSearchItems,
};
