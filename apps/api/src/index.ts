import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { v4 as uuidv4 } from 'uuid';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';

import { errorHandler } from './middleware/errorHandler';
import { authMiddleware, optionalAuth } from './middleware/auth';
import { csrfMiddleware, csrfTokenMiddleware } from './middleware/csrf';
import { validateBody, validateQuery, validateParams } from './middleware/validate';
import { loginRateLimiter } from './middleware/rateLimiters';

import { authRoutes } from './routes/auth';
import { endpointRoutes } from './routes/endpoints';
import { eventRoutes } from './routes/events';
import { statsRoutes } from './routes/stats';
import { ingestRoutes } from './routes/ingest';
import { wsAuthMiddleware } from './middleware/wsAuth';

import { prisma } from '@hookrelay/db';

const app: express.Express = express();
const httpServer = createServer(app);

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  },
});

app.set('io', io);

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use((req, res, next) => {
  req.id = uuidv4();
  res.setHeader('X-Request-ID', req.id);
  next();
});

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(globalLimiter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use(csrfTokenMiddleware);

app.use('/api/auth', loginRateLimiter, authRoutes);
app.use('/api/endpoints', authMiddleware, csrfMiddleware, endpointRoutes);
app.use('/api/events', authMiddleware, eventRoutes);
app.use('/api/stats', authMiddleware, statsRoutes);
app.use('/in', ingestRoutes);

io.use(wsAuthMiddleware);
io.on('connection', (socket) => {
  const userId = socket.data.userId;
  socket.join(`user:${userId}`);
  console.log(`WS connected: user ${userId}, socket ${socket.id}`);

  socket.on('disconnect', () => {
    console.log(`WS disconnected: user ${userId}, socket ${socket.id}`);
  });
});

app.use(errorHandler);

const PORT = process.env.PORT || 4000;

async function start() {
  try {
    await prisma.$connect();
    console.log('Database connected');

    httpServer.listen(PORT, () => {
      console.log(`API server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Only start the server if not in test mode
if (process.env.NODE_ENV !== 'test') {
  start();
}

export { app, httpServer, io, start };