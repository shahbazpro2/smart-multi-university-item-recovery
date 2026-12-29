const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const mongoose = require('mongoose');
const crypto = require('crypto');
const QRCodeLib = require('qrcode');
const Item = require('./models/Item');
const User = require('./models/User');
const University = require('./models/University');
const QRCode = require('./models/QRCode');
const { extractTextTokens, runMatchingForItem } = require('./utils/aiMatchingService');

const DUMMY_ITEMS = [
  {
    title: 'Apple MacBook Air M2 (Space Gray)',
    description: 'Space Gray MacBook Air 13-inch left in a black padded sleeve after the morning CS lecture.',
    privateDetails: 'Has a blue mountain sunset wallpaper and a SZABIST CS Society sticker near the trackpad.',
    customQuestions: [
      { question: 'What is the lock-screen wallpaper?', expectedAnswer: 'Blue mountain sunset' },
      { question: 'What sticker is inside near the trackpad?', expectedAnswer: 'SZABIST CS Society sticker' },
    ],
    category: 'Electronics',
    location: 'CS Lab 3, 2nd Floor',
    city: 'Islamabad',
    color: 'Space Gray',
    brand: 'Apple',
    type: 'found',
    urgent: true,
    universityDomain: 'szabist.edu.pk',
    userEmail: 'staff@szabist.edu.pk',
    images: ['https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=600&q=80'],
    daysAgo: 0,
  },
  {
    title: 'MacBook Air M2 Laptop in Black Sleeve',
    description: 'Lost my Space Gray Apple MacBook Air 13-inch in a padded black sleeve near CS Lab 3.',
    category: 'Electronics',
    location: 'CS Lab 3',
    city: 'Islamabad',
    color: 'Space Gray',
    brand: 'Apple',
    type: 'lost',
    urgent: true,
    universityDomain: 'szabist.edu.pk',
    userEmail: 'student1@szabist.edu.pk',
    images: ['https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=600&q=80'],
    daysAgo: 0,
    generateQR: true,
  },
  {
    title: 'iPhone 14 Pro — Deep Purple',
    description: 'Found an iPhone 14 Pro with a clear MagSafe case on a table at the main cafeteria.',
    privateDetails: 'Small hairline scratch on bottom-right corner and a cat photo on lock screen.',
    customQuestions: [
      { question: 'What animal or photo is on the lock screen?', expectedAnswer: 'Cat photo' },
      { question: 'Where is the small scratch on the screen?', expectedAnswer: 'Bottom right corner' },
    ],
    category: 'Electronics',
    location: 'Main Cafeteria',
    city: 'Islamabad',
    color: 'Purple',
    brand: 'Apple',
    type: 'found',
    urgent: true,
    universityDomain: 'szabist.edu.pk',
    userEmail: 'staff@szabist.edu.pk',
    images: ['https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=600&q=80'],
    daysAgo: 1,
  },
  {
    title: 'Brown Leather Bifold Wallet',
    description: 'Lost my brown leather wallet containing university ID card and bank cards near the library entrance.',
    customQuestions: [
      { question: 'Which bank card is inside the front slot?', expectedAnswer: 'HBL Debit Card' },
      { question: 'What initials are embossed inside?', expectedAnswer: 'AA' },
    ],
    category: 'Wallets/Bags',
    location: 'Library Entrance',
    city: 'Islamabad',
    color: 'Brown',
    brand: 'Jafferjees',
    type: 'lost',
    urgent: true,
    universityDomain: 'szabist.edu.pk',
    userEmail: 'student1@szabist.edu.pk',
    images: ['https://images.unsplash.com/photo-1627123424574-724758594e93?w=600&q=80'],
    daysAgo: 1,
    generateQR: true,
  },
  {
    title: 'AirPods Pro (2nd Gen) Charging Case',
    description: 'Found white Apple AirPods Pro in a navy silicone protective case near Auditorium seats.',
    privateDetails: 'Engraved with "SK-2026" on the front of the charging case.',
    customQuestions: [
      { question: 'What color is the silicone case?', expectedAnswer: 'Navy blue' },
      { question: 'What text is engraved on the front?', expectedAnswer: 'SK-2026' },
    ],
    category: 'Electronics',
    location: 'Main Auditorium, Row D',
    city: 'Islamabad',
    color: 'White',
    brand: 'Apple',
    type: 'found',
    urgent: false,
    universityDomain: 'numl.edu.pk',
    userEmail: 'student2@numl.edu.pk',
    images: ['https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?w=600&q=80'],
    daysAgo: 2,
  },
  {
    title: 'Honda Civic Car Keys with Red Keychain',
    description: 'Found a set of Honda car keys with a red leather fob and two silver house keys in the parking lot.',
    privateDetails: 'Keychain has a small metallic compass charm attached.',
    customQuestions: [
      { question: 'What small charm is attached to the red keychain?', expectedAnswer: 'Metallic compass charm' },
      { question: 'How many extra house keys are on the ring?', expectedAnswer: 'Two silver keys' },
    ],
    category: 'Keys',
    location: 'Student Parking Lot B',
    city: 'Islamabad',
    color: 'Red',
    brand: 'Honda',
    type: 'found',
    urgent: false,
    universityDomain: 'au.edu.pk',
    userEmail: 'student3@au.edu.pk',
    images: ['https://images.unsplash.com/photo-1582139329536-e7284fece509?w=600&q=80'],
    daysAgo: 2,
  },
  {
    title: 'Black Herschel Canvas Backpack',
    description: 'Lost my black laptop backpack with two textbooks, a scientific calculator, and a blue water bottle.',
    category: 'Wallets/Bags',
    location: 'Admin Block Lawn',
    city: 'Islamabad',
    color: 'Black',
    brand: 'Herschel',
    type: 'lost',
    urgent: false,
    universityDomain: 'numl.edu.pk',
    userEmail: 'student2@numl.edu.pk',
    images: ['https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=600&q=80'],
    daysAgo: 3,
  },
  {
    title: 'Casio G-Shock Digital Watch',
    description: 'Found a matte black Casio G-Shock wristwatch near the sports ground benches.',
    privateDetails: 'Back plate has minor scuff and alarm is set for 7:30 AM.',
    customQuestions: [
      { question: 'What color is the watch strap?', expectedAnswer: 'Matte black' },
      { question: 'What time is the daily alarm set to?', expectedAnswer: '7:30 AM' },
    ],
    category: 'Other',
    location: 'Sports Ground Benches',
    city: 'Rawalpindi',
    color: 'Black',
    brand: 'Casio',
    type: 'found',
    urgent: false,
    universityDomain: null, // Public item!
    userEmail: 'student3@au.edu.pk',
    images: ['https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80'],
    daysAgo: 4,
  },
  {
    title: 'Sony WH-1000XM5 Wireless Headphones',
    description: 'Lost matte silver Sony noise-cancelling headphones inside their grey fabric carry case.',
    category: 'Electronics',
    location: 'Library 2nd Floor Quiet Zone',
    city: 'Islamabad',
    color: 'Silver',
    brand: 'Sony',
    type: 'lost',
    urgent: false,
    universityDomain: 'szabist.edu.pk',
    userEmail: 'student1@szabist.edu.pk',
    images: ['https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&q=80'],
    daysAgo: 1,
  },
];

async function seedDummyItems() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const universities = await University.find({});
    const uniByDomain = Object.fromEntries(universities.map(u => [u.domain, u._id]));

    const users = await User.find({});
    const userByEmail = Object.fromEntries(users.map(u => [u.email, u._id]));
    const fallbackUserId = users[0]?._id;

    let createdCount = 0;

    for (const d of DUMMY_ITEMS) {
      const exists = await Item.findOne({ title: d.title });
      if (exists) {
        console.log(`Skipped (already exists): ${d.title}`);
        continue;
      }

      const itemDate = new Date(Date.now() - (d.daysAgo || 0) * 24 * 60 * 60 * 1000);
      const userId = userByEmail[d.userEmail] || fallbackUserId;
      const universityId = d.universityDomain ? (uniByDomain[d.universityDomain] || null) : null;

      const item = await Item.create({
        title: d.title,
        description: d.description,
        privateDetails: d.privateDetails || '',
        customQuestions: d.customQuestions || [],
        category: d.category,
        location: d.location,
        city: d.city,
        color: d.color,
        brand: d.brand,
        date: itemDate,
        type: d.type,
        status: 'active',
        urgent: Boolean(d.urgent),
        images: d.images,
        imagePending: false,
        textTokens: extractTextTokens(d),
        user: userId,
        universityId,
      });

      if (d.generateQR) {
        const codeString = `SMUIRS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const imageUrl = await QRCodeLib.toDataURL(codeString, {
          width: 300,
          margin: 2,
          color: { dark: '#0B1120', light: '#ffffff' },
        });
        await QRCode.create({ itemId: item._id, ownerId: userId, codeString, imageUrl });
        item.qrCodeId = codeString;
        await item.save();
      }

      await runMatchingForItem(item, { crossUniversity: true });
      createdCount += 1;
      console.log(`Created ${d.type.toUpperCase()}: ${d.title}${item.qrCodeId ? ` [QR: ${item.qrCodeId}]` : ''}`);
    }

    console.log(`\nSeeded ${createdCount} dummy item(s) with images!`);
    process.exit(0);
  } catch (err) {
    console.error('Seed dummy items error:', err);
    process.exit(1);
  }
}

seedDummyItems();
