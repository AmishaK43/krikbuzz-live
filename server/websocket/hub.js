import { WebSocketServer, WebSocket } from 'ws';
import prisma from '../config/db.js';
import {
  publishMatchEvent
} from '../services/eventBus.service.js';
import {
  matchEvents,
  formatBall
} from '../services/match.service.js';

const clients = new Set();

function send(client, event, serialized) {
  if (client.ws.readyState !== WebSocket.OPEN) {
    return false;
  }

  // Prevent unbounded memory growth from slow fans.
  if (client.ws.bufferedAmount > 1000000) {
    client.ws.close(1013, 'Reconnect for replay');
    return false;
  }

  client.ws.send(
    serialized ?? JSON.stringify(event)
  );

  return true;
}

function deliver(client, event, serialized) {
  if (event.type === 'ball') {

    // Ignore previously delivered events.
    if (event.seq <= client.lastSeq) {
      return;
    }

    // Never silently skip a sequence.
    if (event.seq !== client.lastSeq + 1) {
      client.ws.close(
        1013,
        'Sequence gap. Reconnect'
      );

      return;
    }

    if (send(client, event, serialized)) {
      client.lastSeq = event.seq;
    }

    return;
  }

  send(client, event, serialized);
}

export function broadcastMatch(matchId, event) {

  // Serialize once, reuse for every connected fan.
  const serialized = JSON.stringify(event);

  for (const client of clients) {
    if (client.matchId !== matchId) {
      continue;
    }

    if (client.ws.readyState !== WebSocket.OPEN) {
      continue;
    }

    if (client.replaying) {
      client.pending.push(event);

      if (client.pending.length > 2000) {
        client.ws.close(1013, 'Replay backlog');
      }

    } else {
      deliver(client, event, serialized);
    }
  }
}
export function initializeWebSocket(server) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 4096,
    perMessageDeflate: false
  });

  server.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(
        req.url,
        'http://localhost'
      );

      const matchId = url.searchParams.get('matchId');
      const rawSince = url.searchParams.get('since') ?? '0';

      if (
        url.pathname !== '/ws' ||
        matchId !== 'demo' ||
        !/^[0-9]+$/.test(rawSince)
      ) {
        socket.destroy();
        return;
      }

      const since = Number(rawSince);

      if (
        !Number.isSafeInteger(since) ||
        since > 2147483647
      ) {
        socket.destroy();
        return;
      }

      socket.setNoDelay(true);
      socket.setKeepAlive(true, 30000);

      wss.handleUpgrade(req, socket, head, ws => {
        wss.emit('connection', ws, matchId, since);
      });

    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (ws, matchId, since) => {
    const client = {
      ws,
      matchId,
      lastSeq: since,
      replaying: true,
      pending: [],
      alive: true
    };

    // Register BEFORE fetching history.
    clients.add(client);

    ws.on('pong', () => {
      client.alive = true;
    });

    ws.on('close', () => {
      clients.delete(client);
    });

    ws.on('error', () => {
      clients.delete(client);
      ws.terminate();
    });

    try {
      const match = await prisma.match.findUnique({
        where: { id: matchId }
      });

      if (!match || since > match.seq) {
        ws.close(1008, 'Invalid match or sequence');
        return;
      }

      const highWaterMark = match.seq;

      // Replay old deliveries in batches.
      while (
        client.lastSeq < highWaterMark &&
        ws.readyState === WebSocket.OPEN
      ) {
        const missedBalls = await prisma.ball.findMany({
          where: {
            matchId,
            seq: {
              gt: client.lastSeq,
              lte: highWaterMark
            }
          },
          orderBy: { seq: 'asc' },
          take: 250
        });

        if (!missedBalls.length) {
          ws.close(1011, 'Stored sequence gap');
          return;
        }

        for (const ball of missedBalls) {
          deliver(client, formatBall(ball));
        }
      }

      // Flush events that arrived during replay.
      for (const event of client.pending) {
        deliver(client, event);
      }

      client.pending = [];
      client.replaying = false;

      send(client, {
        type: 'ready',
        seq: client.lastSeq
      });

      console.log(
        `Fan connected. Total: ${clients.size}`
      );

    } catch (error) {
      console.error('Replay failed:', error);
      ws.close(1011, 'Replay failed');
    }
  });

    function distributeEvent(event) {
    // Deliver immediately to local fans.
    broadcastMatch(event.matchId, event);

    // Forward to other backend instances.
    void publishMatchEvent(event);
  }

  const ballListener = distributeEvent;
  const leaderboardListener = distributeEvent;
  const chatListener = distributeEvent;
  const commentaryListener = distributeEvent;
  const summaryListener = distributeEvent;

  matchEvents.on('ball', ballListener);
  matchEvents.on('leaderboard', leaderboardListener);
  matchEvents.on('chat', chatListener);
  matchEvents.on('commentary', commentaryListener);
  matchEvents.on('summary', summaryListener);
  const heartbeat = setInterval(() => {
    for (const client of clients) {
      if (!client.alive) {
        client.ws.terminate();
        clients.delete(client);
        continue;
      }

      if (client.ws.readyState === WebSocket.OPEN) {
        client.alive = false;
        client.ws.ping();
      }
    }
  }, 15000);

  console.log('WebSocket hub initialized');

  return function stopWebSocket() {
    clearInterval(heartbeat);

    matchEvents.off('ball', ballListener);
    matchEvents.off('leaderboard', leaderboardListener);
    matchEvents.off('chat', chatListener);
    matchEvents.off('commentary', commentaryListener);
    matchEvents.off('summary', summaryListener);
    for (const client of clients) {
      client.ws.terminate();
    }

    clients.clear();
    wss.close();
  };
}