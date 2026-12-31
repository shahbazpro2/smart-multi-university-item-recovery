const path = require('path');
const http = require('http');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');
const { setIO } = require('./utils/socketService');

const app = express();
const server = http.createServer(app);

// Socket.io runs when hosted as a persistent server (local/VM)
if (!process.env.VERCEL) {
  const io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'] },
  });
  setIO(io);

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) return next(new Error('Unauthorized'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = String(decoded.userId);
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.userId}`);

    socket.on('conversation:join', (conversationId) => {
      if (conversationId) socket.join(`conv:${conversationId}`);
    });

    socket.on('conversation:leave', (conversationId) => {
      if (conversationId) socket.leave(`conv:${conversationId}`);
    });

    socket.on('typing', ({ conversationId, isTyping }) => {
      if (conversationId) {
        socket.to(`conv:${conversationId}`).emit('typing', {
          conversationId,
          isTyping: Boolean(isTyping),
        });
      }
    });
  });
}

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Rate limiting on auth endpoints (SRS Section 3.3.3)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication requests. Please try again shortly.' },
});

// Serverless-safe cached MongoDB connection
let dbConnectPromise = null;
let seededAdminChecked = false;

async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI / MONGODB_URI environment variable is not set.');
  }
  if (!dbConnectPromise) {
    dbConnectPromise = mongoose
      .connect(mongoUri, { bufferCommands: false })
      .then(async (conn) => {
        console.log('MongoDB connected');
        if (!seededAdminChecked) {
          seededAdminChecked = true;
          try {
            const User = require('./models/User');
            const bcrypt = require('bcryptjs');
            const superEmail = 'superadmin@smuirs.edu.pk';
            const superExists = await User.findOne({ email: superEmail });
            if (!superExists) {
              const hashedSuper = await bcrypt.hash('superadmin123', 10);
              await User.create({
                name: 'Super Admin',
                email: superEmail,
                password: hashedSuper,
                role: 'superadmin',
                accountType: 'public',
                isVerified: true,
                isActive: true,
              });
              console.log('Default Super User created: superadmin@smuirs.edu.pk / superadmin123');
            }
            const adminEmail = 'admin@university.edu';
            const adminExists = await User.findOne({ email: adminEmail });
            if (!adminExists) {
              const hashed = await bcrypt.hash('admin123', 10);
              await User.create({ name: 'System Admin', email: adminEmail, password: hashed, role: 'admin', accountType: 'public' });
              console.log('Default admin created: admin@university.edu / admin123');
            }
          } catch (e) {
            console.log('Default admin check skipped:', e.message);
          }
        }
        return conn;
      })
      .catch((err) => {
        dbConnectPromise = null;
        throw err;
      });
  }
  return dbConnectPromise;
}

// Health check route (no DB required)
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Smart Multi-University Item Recovery System API',
    dbConfigured: Boolean(process.env.MONGO_URI || process.env.MONGODB_URI),
    dbState: mongoose.connection.readyState,
  });
});

// Ensure MongoDB is connected before handling /api routes
app.use('/api', async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('MongoDB connection error:', err.message);
    res.status(503).json({ error: 'Database connection unavailable. Please check MONGO_URI.' });
  }
});

// Routes
app.use('/api/auth', authLimiter, require('./routes/auth'));
app.use('/api/university', require('./routes/university'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/profile', require('./routes/profile'));
app.use('/api/items', require('./routes/items'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/matches', require('./routes/matches'));
app.use('/api/qr', require('./routes/qr'));
app.use('/api/claims', require('./routes/claims'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/saved-searches', require('./routes/savedSearches'));

if (!process.env.VERCEL) {
  connectDB().catch((err) => console.log('MongoDB error:', err.message));
  const PORT = process.env.PORT || 5001;
  server.listen(PORT, () => console.log(`Server running on port ${PORT} (HTTP + Socket.io)`));
}

module.exports = app;
