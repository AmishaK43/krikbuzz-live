import WebSocket from 'ws';
import assert from 'node:assert/strict';

const API = 'http://localhost:4000';
const WS = 'ws://localhost:4000/ws';

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

const connections = [];

async function getMatch() {
  const response = await fetch(`${API}/api/matches/demo`);

  assert.equal(response.status, 200);

  return response.json();
}

function connect(since) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(
      `${WS}?matchId=demo&since=${since}`
    );

    const client = {
      ws,
      lastSeq: since,
      balls: [],
      errors: []
    };

    connections.push(client);

    const timeout = setTimeout(() => {
      reject(new Error('Connection timed out'));
    }, 15000);

    ws.on('message', raw => {
      const event = JSON.parse(raw.toString());

      if (event.type === 'ball') {
        if (event.seq !== client.lastSeq + 1) {
          client.errors.push(
            `Sequence mismatch: ${event.seq}`
          );
        }

        client.lastSeq = event.seq;

        client.balls.push({
          ...event,
          receivedAt: Date.now()
        });
      }

      if (event.type === 'ready') {
        clearTimeout(timeout);
        resolve(client);
      }
    });

    ws.on('error', error => {
      clearTimeout(timeout);
      reject(error);
    });
  });
}

try {
  const match = await getMatch();

  console.log('Connecting 50 fans...');

  const clients = await Promise.all(
    Array.from(
      { length: 50 },
      () => connect(match.seq)
    )
  );

  console.log('50 clients connected.');

  const target = (await getMatch()).seq + 1;

  const deadline = Date.now() + 10000;

  while (
    !clients.every(client =>
      client.balls.some(ball => ball.seq === target)
    )
  ) {
    if (Date.now() > deadline) {
      throw new Error('Fan-out test timed out');
    }

    await sleep(50);
  }

  const delays = clients.map(client => {
    const ball = client.balls.find(
      entry => entry.seq === target
    );

    return ball.receivedAt -
      new Date(ball.timestamp).getTime();
  });

  const maxDelay = Math.max(...delays);

  assert.ok(maxDelay <= 1000);
  assert.ok(clients.every(c => c.errors.length === 0));

  console.log('PASS: All 50 fans received the delivery');
  console.log(`Maximum observed latency: ${maxDelay}ms`);

  // Disconnect and reconnect one fan
  const disconnected = clients[0];
  const lastSeq = disconnected.lastSeq;

  disconnected.ws.close();

  await sleep(5500);

  const reconnected = await connect(lastSeq);

  assert.ok(reconnected.balls.length >= 2);
  assert.equal(reconnected.errors.length, 0);
  assert.equal(reconnected.balls[0].seq, lastSeq + 1);

  console.log('PASS: Missed balls replayed in order');
  console.log(
    `Replayed ${reconnected.balls.length} deliveries`
  );

  console.log('REALTIME TESTS PASSED');

} finally {
  for (const client of connections) {
    client.ws.terminate();
  }
}