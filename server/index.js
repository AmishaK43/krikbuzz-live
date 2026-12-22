import 'dotenv/config';
import { createServer } from 'node:http';
import app from './app.js';
import prisma from './config/db.js';

import {
  initializeDemoMatch
} from './services/match.service.js';

import {
  startSimulator,
  stopSimulator
} from './services/simulator.service.js';

const PORT = Number(process.env.PORT || 4000);

const server = createServer(app);

async function startServer() {
  try {
    await prisma.$connect();

    console.log(
      'PostgreSQL connected successfully'
    );

    await initializeDemoMatch();

    console.log('Demo match initialized');

    server.listen(PORT, () => {
      console.log(
        `Krikbuzz Live running on http://localhost:${PORT}`
      );

      if (process.env.DISABLE_SIMULATOR !== '1') {
        startSimulator();
      }
    });

  } catch (error) {
    console.error('Server startup failed:', error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

async function shutdown() {
  await stopSimulator();

  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

startServer();