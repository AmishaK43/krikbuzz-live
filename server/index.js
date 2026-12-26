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

import {
  initializeWebSocket,
  broadcastMatch
} from './websocket/hub.js';

import {
  connectRedis,
  disconnectRedis
} from './config/redis.js';

import {
  initializeEventBus,
  stopEventBus
} from './services/eventBus.service.js';
const PORT = Number(process.env.PORT || 4000);

const server = createServer(app);

const stopWebSocket = initializeWebSocket(server);

let shuttingDown = false;

async function startServer() {
  try {
    await prisma.$connect();

    console.log(
      'PostgreSQL connected successfully'
    );

    await connectRedis();
    await initializeEventBus(event => {
      broadcastMatch(event.matchId, event);
    });
    console.log(
      'Redis connected successfully'
    );

    await initializeDemoMatch();

    console.log('Demo match initialized');

    await new Promise((resolve, reject) => {
      server.once('error', reject);

      server.listen(PORT, '0.0.0.0', () => {
        server.removeListener('error', reject);
        resolve();
      });
    });

    console.log(
      `Krikbuzz Live running on port ${PORT}`
    );

    if (process.env.DISABLE_SIMULATOR !== '1') {
      startSimulator();
    }

  } catch (error) {
    console.error('Server startup failed:', error);

    await stopEventBus().catch(error => {
  console.error(
    'Event bus shutdown failed:',
    error.message
  );
});

await Promise.allSettled([
  prisma.$disconnect(),
  disconnectRedis()
]);
    process.exit(1);
  }
}

async function shutdown() {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  console.log('Gracefully shutting down...');

  const forceExit = setTimeout(() => {
    console.error('Shutdown timed out');
    process.exit(1);
  }, 15000);

  forceExit.unref();

  try {
    await stopSimulator();

    stopWebSocket();

    await new Promise((resolve, reject) => {
      server.close(error => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });

    await stopEventBus().catch(error => {
  console.error(
    'Event bus shutdown failed:',
    error.message
  );
});

await Promise.allSettled([
  prisma.$disconnect(),
  disconnectRedis()
]);

    clearTimeout(forceExit);

    console.log('Server stopped successfully');

    process.exit(0);

  } catch (error) {
    console.error('Shutdown failed:', error);

    process.exit(1);
  }
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

startServer();