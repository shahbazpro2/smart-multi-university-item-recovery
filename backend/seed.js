require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const mongoose = require('mongoose');
const University = require('./models/University');

mongoose.connect(process.env.MONGO_URI).then(async () => {
  // Remove old entries first to avoid duplicates
  await University.deleteMany({});

  await University.insertMany([
    {
      name: "SZABIST University Islamabad",
      domain: "szabist.edu.pk",
      city: "Islamabad",
      isActive: true,
    },
    {
      name: "NUML University Islamabad",
      domain: "numl.edu.pk",
      city: "Islamabad",
      isActive: true,
    },
    {
      name: "AIR University Islamabad",
      domain: "au.edu.pk",
      city: "Islamabad",
      isActive: true,
    },
  ]);

  console.log("✅ Universities seeded successfully!");
  process.exit();
}).catch(err => {
  console.log("❌ Error:", err);
  process.exit(1);
});