import WebSocket from 'ws';
import assert from 'node:assert/strict';

const CLIENTS_PER_SERVER = 25;
const TOTAL_BALLS = 5;

const clients = [];
const expected = new Map();

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

async function connect(port, since) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(
      `ws://localhost:${port}/ws?matchId=demo&since=${since}`
    );

    const client = {
      ws,
      port,
      lastSeq: since,
      balls: new Map(),
      errors: []
    };

    clients.push(client);

    const timer = setTimeout(() => {
      reject(new Error('Connection timeout'));
    }, 10000);

    ws.on('message', raw => {
      const event = JSON.parse(raw.toString());

      if (event.type === 'ball') {
        if (event.seq !== client.lastSeq + 1) {
          client.errors.push(
            `Sequence error: ${event.seq}`
          );
        }

        client.lastSeq = event.seq;

        client.balls.set(event.seq, {
          event,
          receivedAt: Date.now()
        });
      }

      if (event.type === 'ready') {
        clearTimeout(timer);
        resolve(client);
      }
    });

    ws.on('error', error => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function run() {
  const response = await fetch(
    'http://localhost:4000/api/matches/demo/recent'
  );

  const { match } = await response.json();

  console.log('Connecting 50 fans...');

  await Promise.all(
    [4000, 4001].flatMap(port =>
      Array.from(
        { length: CLIENTS_PER_SERVER },
        () => connect(port, match.seq)
      )
    )
  );

  console.log('PASS: 25 fans on Backend A');
  console.log('PASS: 25 fans on Backend B');

  const snapshot = await fetch(
    'http://localhost:4000/api/matches/demo/recent'
  ).then(res => res.json());

  const firstSeq = snapshot.match.seq + 1;

  for (let i = 0; i < TOTAL_BALLS; i++) {
    expected.set(firstSeq + i, true);
  }

  const deadline = Date.now() + 30000;

  while (
    !clients.every(client =>
      [...expected.keys()].every(seq =>
        client.balls.has(seq)
      )
    )
  ) {
    if (Date.now() > deadline) {
      throw new Error('Delivery timeout');
    }

    await sleep(25);
  }

  let maxSpread = 0;
  let maxLatency = 0;

  for (const seq of expected.keys()) {
    const deliveries = clients.map(
      client => client.balls.get(seq)
    );

    const times = deliveries.map(
      delivery => delivery.receivedAt
    );

    maxSpread = Math.max(
      maxSpread,
      Math.max(...times) - Math.min(...times)
    );

    for (const delivery of deliveries) {
      assert.deepEqual(
        delivery.event,
        deliveries[0].event
      );

      maxLatency = Math.max(
        maxLatency,
        delivery.receivedAt -
          Date.parse(delivery.event.timestamp)
      );
    }
  }

  for (const client of clients) {
    assert.equal(client.errors.length, 0);
  }

  console.log('PASS: All 250 deliveries received');
  console.log('PASS: Identical events on both servers');
  console.log('PASS: No duplicate or missing sequences');

  console.log(
    `Maximum arrival spread: ${maxSpread} ms`
  );

  console.log(
    `Maximum delivery latency: ${maxLatency} ms`
  );

  assert.ok(
    maxLatency <= 1000,
    'Delivery latency exceeded 1000 ms'
  );

  console.log('PASS: Delivery latency within 1 second');
  console.log('REDIS SCALING TEST PASSED');
}

try {
  await run();
} catch (error) {
  console.error('FAIL:', error.message);
  process.exitCode = 1;
} finally {
  for (const client of clients) {
    client.ws.terminate();
  }
}