const University = require('../models/University');

exports.getUniversities = async (req, res) => {
  try {
    const universities = await University.find({ isActive: true });
    res.json(universities);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch universities' });
  }
};

exports.verifyDomain = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const emailDomain = email.split('@')[1].toLowerCase();
    
    // Find all active universities
    const universities = await University.find({ isActive: true });
    
    // Find matching university by domain (exact or suffix match to support subdomains)
    const university = universities.find(u => {
      const uDomain = u.domain.toLowerCase();
      return emailDomain === uDomain || emailDomain.endsWith('.' + uDomain);
    });

    if (!university) {
      return res.status(400).json({ 
        error: 'Your email domain is not recognized. Please use your authorized university email.' 
      });
    }

    res.json({ universityId: university._id, universityName: university.name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};