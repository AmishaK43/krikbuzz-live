import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import prisma from './config/db.js';
import authRoutes from './routes/auth.routes.js';
import matchRoutes from './routes/match.routes.js';
const app = express();

app.disable('x-powered-by');

app.use(helmet());
app.use(express.json({ limit: '16kb' }));
app.use('/api/matches', matchRoutes);
app.use('/api/auth', authRoutes);
app.get('/api/health', async (req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: 'ok' });
});

app.use((req, res) => {
  res.status(404).json({
    error: 'Endpoint not found'
  });
});

app.use((err, req, res, next) => {
  console.error(err);

  res.status(err.status || 500).json({
    error: err.status 
      ? err.message 
      : 'Internal server error'
  });
});

export default app;