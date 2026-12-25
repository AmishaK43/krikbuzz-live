import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import { fileURLToPath } from 'node:url';

import prisma from './config/db.js';
import authRoutes from './routes/auth.routes.js';
import matchRoutes from './routes/match.routes.js';
import pushRoutes from './routes/push.routes.js';
const app = express();

const distPath = fileURLToPath(
  new URL('../dist/', import.meta.url)
);

const publicOrigin = new URL(
  process.env.PUBLIC_ORIGIN ||
  `http://localhost:${process.env.PORT || 4000}`
);

const websocketOrigin = publicOrigin.origin.replace(
  /^http/,
  'ws'
);

app.disable('x-powered-by');

// Configure only when deployed behind a trusted proxy.
if (process.env.TRUST_PROXY_HOPS) {
  const hops = Number(process.env.TRUST_PROXY_HOPS);

  if (Number.isInteger(hops) && hops > 0) {
    app.set('trust proxy', hops);
  }
}

// Security headers
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        connectSrc: [
          "'self'",
          websocketOrigin
        ],
        upgradeInsecureRequests:
          publicOrigin.protocol === 'https:' ? [] : null
      }
    }
  })
);

app.use(express.json({ limit: '16kb' }));

// Health check
app.get('/api/health', async (req, res) => {
  await prisma.$queryRaw`SELECT 1`;

  res.json({
    status: 'ok'
  });
});

// API routes
app.use('/api/matches', matchRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/push', pushRoutes);
// Unknown API routes must return JSON, not HTML.
app.use('/api', (req, res) => {
  res.status(404).json({
    error: 'Endpoint not found'
  });
});

// Serve production React build.
app.use(express.static(distPath));

// Handle unknown routes.
app.use((req, res) => {
  res.status(404).json({
    error: 'Endpoint not found'
  });
});

// Centralized error handling
app.use((err, req, res, next) => {
  console.error(err);

  if (res.headersSent) {
    return next(err);
  }

  const status = Number(err.status || err.statusCode);

  const safeStatus =
    Number.isInteger(status) &&
    status >= 400 &&
    status <= 599
      ? status
      : 500;

  res.status(safeStatus).json({
    error:
      safeStatus < 500
        ? err.message
        : 'Internal server error'
  });
});

export default app;