const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');
const University = require('./models/University');

const TEST_USERS = [
  {
    name: 'Ali Ahmed',
    email: 'student1@szabist.edu.pk',
    password: 'password123',
    role: 'student',
    universityDomain: 'szabist.edu.pk',
  },
  {
    name: 'Sara Khan',
    email: 'student2@numl.edu.pk',
    password: 'password123',
    role: 'student',
    universityDomain: 'numl.edu.pk',
  },
  {
    name: 'Usman Tariq',
    email: 'student3@au.edu.pk',
    password: 'password123',
    role: 'student',
    universityDomain: 'au.edu.pk',
  },
  {
    name: 'Dr. Bilal Hassan',
    email: 'staff@szabist.edu.pk',
    password: 'password123',
    role: 'staff',
    universityDomain: 'szabist.edu.pk',
  },
];

async function seedTestUsers() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    const universities = await University.find({});
    const uniByDomain = Object.fromEntries(universities.map(u => [u.domain, u._id]));

    for (const u of TEST_USERS) {
      const existing = await User.findOne({ email: u.email });
      if (existing) {
        console.log(`Skipped (already exists): ${u.email}`);
        continue;
      }
      const hashedPassword = await bcrypt.hash(u.password, 10);
      await User.create({
        name: u.name,
        email: u.email,
        password: hashedPassword,
        role: u.role,
        universityId: uniByDomain[u.universityDomain] || null,
      });
      console.log(`Created ${u.role}: ${u.email} / ${u.password}`);
    }

    console.log('Test users seeding complete.');
    process.exit(0);
  } catch (err) {
    console.error('Error seeding test users:', err);
    process.exit(1);
  }
}

seedTestUsers();
