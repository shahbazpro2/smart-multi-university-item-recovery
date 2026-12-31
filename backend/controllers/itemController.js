const Item = require('../models/Item');
const Claim = require('../models/Claim');
const {
  extractImageFeatureVector,
  extractTextTokens,
  runMatchingForItem,
  visualSearchItems,
} = require('../utils/aiMatchingService');
const { logUserActivity } = require('../utils/notificationService');

// Strip hidden privateDetails unless viewer is the item owner or an admin
function sanitizeItemForViewer(item, viewer) {
  const obj = item.toObject ? item.toObject() : { ...item };
  const ownerId = obj.user?._id ? String(obj.user._id) : String(obj.user);
  const viewerId = String(viewer._id);
  if (ownerId !== viewerId && viewer.role !== 'admin' && viewer.role !== 'superadmin') {
    obj.hasPrivateDetails = Boolean(obj.privateDetails && obj.privateDetails.trim());
    obj.customQuestionsCount = Array.isArray(obj.customQuestions) ? obj.customQuestions.length : 0;
    delete obj.privateDetails;
    delete obj.customQuestions;
  } else {
    obj.customQuestionsCount = Array.isArray(obj.customQuestions) ? obj.customQuestions.length : 0;
  }
  return obj;
}

exports.createItem = async (req, res) => {
  try {
    const {
      title, description, privateDetails, customQuestions, category, location,
      city, area, color, brand, showPhoneToPublic, contactPhone, coords,
      date, type, images, qrCodeId, urgent, crossUniversity, universityId,
    } = req.body;

    if (!title || !description || !category || !location || !date || !type) {
      return res.status(400).json({ error: 'Please provide all required fields.' });
    }

    // Resolve universityId: explicit selection from form ('public' -> null), else default to user's universityId
    let resolvedUniversityId = null;
    if (universityId === 'public' || universityId === null || universityId === '') {
      resolvedUniversityId = null;
    } else if (universityId) {
      resolvedUniversityId = universityId;
    } else if (req.user.universityId) {
      resolvedUniversityId = req.user.universityId._id || req.user.universityId;
    }

    const imgArray = Array.isArray(images) ? images.filter(Boolean).slice(0, 4) : [];
    const imagePending = imgArray.length === 0;

    let featureVector = [];
    if (imgArray.length > 0) {
      const vec = extractImageFeatureVector(imgArray[0]);
      if (vec) featureVector = vec;
    }

    const textTokens = extractTextTokens({ title, description, category, location });

    const cleanCustomQuestions = Array.isArray(customQuestions)
      ? customQuestions
          .filter(q => q && String(q.question || '').trim() && String(q.expectedAnswer || '').trim())
          .slice(0, 10)
          .map(q => ({
            question: String(q.question).trim(),
            expectedAnswer: String(q.expectedAnswer).trim(),
          }))
      : [];

    const newItem = new Item({
      title: String(title).trim(),
      description: String(description).trim(),
      privateDetails: privateDetails ? String(privateDetails).trim() : '',
      customQuestions: cleanCustomQuestions,
      category,
      location: String(location).trim(),
      city: city ? String(city).trim() : 'Islamabad',
      area: area ? String(area).trim() : '',
      color: color ? String(color).trim() : '',
      brand: brand ? String(brand).trim() : '',
      showPhoneToPublic: Boolean(showPhoneToPublic),
      contactPhone: showPhoneToPublic && contactPhone ? String(contactPhone).trim() : '',
      coords: coords && coords.lat && coords.lng ? { lat: Number(coords.lat), lng: Number(coords.lng) } : { lat: null, lng: null },
      date,
      type,
      urgent: Boolean(urgent),
      images: imgArray,
      imagePending,
      featureVector,
      textTokens,
      qrCodeId: qrCodeId ? String(qrCodeId).trim().toUpperCase() : null,
      user: req.user._id,
      universityId: resolvedUniversityId,
    });

    await newItem.save();
    await logUserActivity(req.user._id, `Reported ${type} item: "${newItem.title}"`);

    const matches = await runMatchingForItem(newItem, { crossUniversity: Boolean(crossUniversity) });

    res.status(201).json({
      message:
        matches.length > 0
          ? `Item reported! AI found ${matches.length} potential match(es).`
          : 'Item reported successfully!',
      item: newItem,
      matchesFound: matches.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error while reporting item' });
  }
};

exports.getItems = async (req, res) => {
  try {
    const {
      query, category, location, city, color, brand, type, status, sortBy,
      dateFrom, dateTo, mine, crossUniversity, includeRecovered, universityId,
    } = req.query;

    const filter = { type: { $ne: 'registered' } };
    if (mine === 'true') {
      filter.user = req.user._id;
      delete filter.type;
    } else if (universityId && universityId !== 'all') {
      filter.universityId = universityId === 'public' ? null : universityId;
    } else if (crossUniversity !== 'true' && req.user.accountType !== 'public' && req.user.universityId && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      // University accounts see their own university's items by default
      filter.universityId = req.user.universityId._id || req.user.universityId;
    }

    if (type) filter.type = type;
    if (status) {
      filter.status = status;
    } else if (mine !== 'true' && includeRecovered === 'false') {
      filter.status = { $nin: ['recovered', 'resolved'] };
    }

    if (category && category !== 'All') filter.category = category;
    if (location) filter.location = { $regex: location, $options: 'i' };
    if (city && city !== 'All') filter.city = { $regex: city, $options: 'i' };
    if (color && color !== 'All') filter.color = { $regex: color, $options: 'i' };
    if (brand && brand !== 'All') filter.brand = { $regex: brand, $options: 'i' };

    if (dateFrom || dateTo) {
      filter.date = {};
      if (dateFrom) filter.date.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    if (query && query.trim()) {
      const regex = new RegExp(query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { title: regex },
        { description: regex },
        { category: regex },
        { location: regex },
      ];
    }

    let sortOption = { urgent: -1, createdAt: -1 };
    if (sortBy === 'oldest') sortOption = { createdAt: 1 };
    else if (sortBy === 'date') sortOption = { date: -1 };

    const items = await Item.find(filter)
      .sort(sortOption)
      .populate('user', 'name role profileImage reputationScore badges')
      .populate('universityId', 'name city')
      .lean();

    res.json(items.map(i => sanitizeItemForViewer(i, req.user)));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error while fetching items' });
  }
};

exports.visualSearch = async (req, res) => {
  try {
    const { image, type, crossUniversity } = req.body;
    if (!image) return res.status(400).json({ error: 'Please upload a photo to search.' });

    const baseFilter = {
      type: type || { $in: ['lost', 'found'] },
      status: { $nin: ['recovered', 'resolved'] },
    };
    if (crossUniversity !== true && req.user.universityId && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      baseFilter.universityId = req.user.universityId._id || req.user.universityId;
    }

    const results = await visualSearchItems(image, baseFilter);
    res.json({ count: results.length, items: results });
  } catch (err) {
    console.error('Visual search error:', err);
    res.status(500).json({ error: 'Visual search failed.' });
  }
};

exports.getItemById = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id)
      .populate('user', 'name role profileImage reputationScore badges')
      .populate('universityId', 'name city')
      .lean();
    if (!item) return res.status(404).json({ error: 'Item not found.' });

    const sanitized = sanitizeItemForViewer(item, req.user);
    const ownerId = item.user?._id ? String(item.user._id) : String(item.user);
    const isOwner = ownerId === String(req.user._id);
    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const hasQuestions = Array.isArray(item.customQuestions) && item.customQuestions.length > 0;

    let userClaimStatus = null;
    if (!isOwner && hasQuestions) {
      const claim = await Claim.findOne({ itemId: item._id, claimantId: req.user._id })
        .sort({ createdAt: -1 })
        .select('claimStatus');
      userClaimStatus = claim ? claim.claimStatus : null;
    }

    sanitized.requiresVerificationForChat = Boolean(hasQuestions && !isOwner && !isAdmin);
    sanitized.userClaimStatus = userClaimStatus;
    sanitized.canChat = isOwner || isAdmin || !hasQuestions || userClaimStatus === 'approved';

    res.json(sanitized);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load item details.' });
  }
};

exports.updateItem = async (req, res) => {
  try {
    const { id } = req.params;
    const item = await Item.findById(id);
    if (!item) return res.status(404).json({ error: 'Item not found' });

    if (item.user.toString() !== req.user._id.toString() && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Not authorized to update this item' });
    }

    // Whitelist editable fields
    const allowed = ['title', 'description', 'privateDetails', 'customQuestions', 'category', 'location', 'city', 'area', 'color', 'brand', 'showPhoneToPublic', 'contactPhone', 'coords', 'date', 'status', 'images', 'qrCodeId', 'urgent', 'universityId'];
    const updates = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }

    if (updates.images) {
      updates.images = Array.isArray(updates.images) ? updates.images.filter(Boolean).slice(0, 4) : [];
      updates.imagePending = updates.images.length === 0;
      if (updates.images.length > 0) {
        const vec = extractImageFeatureVector(updates.images[0]);
        if (vec) updates.featureVector = vec;
      }
    }
    if (updates.title || updates.description || updates.category || updates.location) {
      updates.textTokens = extractTextTokens({
        title: updates.title || item.title,
        description: updates.description || item.description,
        category: updates.category || item.category,
        location: updates.location || item.location,
      });
    }

    const updatedItem = await Item.findByIdAndUpdate(id, updates, { new: true });
    if (updates.status === 'recovered' || updates.status === 'resolved') {
      await logUserActivity(req.user._id, `Marked "${updatedItem.title}" as recovered`);
    } else {
      await logUserActivity(req.user._id, `Updated report: "${updatedItem.title}"`);
    }

    res.json({ message: 'Item updated successfully', item: updatedItem });
  } catch (err) {
    res.status(500).json({ error: 'Server error while updating item' });
  }
};

exports.deleteItem = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found.' });

    if (item.user.toString() !== req.user._id.toString() && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Not authorized to delete this item.' });
    }

    await Item.findByIdAndDelete(req.params.id);
    await logUserActivity(req.user._id, `Deleted item report: "${item.title}"`);
    res.json({ message: 'Item deleted successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete item.' });
  }
};
