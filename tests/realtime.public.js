import WebSocket from 'ws';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

const API = (
  process.env.TEST_BASE_URL ||
  'https://krikbuzz-live-production-1e2108f0.up.railway.app'
).replace(/\/$/, '');

const WS = API.replace(/^http/, 'ws') + '/ws';

const CLIENT_COUNT = 50;
const DELIVERY_COUNT = 5;
const connections = [];

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

async function getJSON(path) {
  const response = await fetch(`${API}${path}`, {
    signal: AbortSignal.timeout(15000)
  });

  assert.equal(response.status, 200);

  return response.json();
}

async function getMatch() {
  return getJSON('/api/matches/demo');
}

async function waitFor(condition, timeout, message) {
  const deadline = performance.now() + timeout;

  while (!condition()) {
    if (performance.now() > deadline) {
      throw new Error(message);
    }

    await sleep(25);
  }
}

function connect(since) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(
      `${WS}?matchId=demo&since=${since}`
    );

    const client = {
      ws,
      lastSeq: since,
      readySeq: null,
      balls: new Map(),
      errors: [],
      expectedClose: false
    };

    connections.push(client);

    const timeout = setTimeout(() => {
      ws.terminate();
      reject(new Error('Connection timed out'));
    }, 20000);

    ws.on('message', raw => {
      try {
        const event = JSON.parse(raw.toString());

        if (event.type === 'ball') {

          if (!Number.isInteger(event.seq)) {
            client.errors.push('Invalid sequence number');
          }

          if (client.balls.has(event.seq)) {
            client.errors.push(
              `Duplicate delivery: ${event.seq}`
            );
          }

          if (event.seq !== client.lastSeq + 1) {
            client.errors.push(
              `Sequence mismatch: expected ${
                client.lastSeq + 1
              }, received ${event.seq}`
            );
          }

          client.lastSeq = event.seq;

          client.balls.set(event.seq, {
            ...event,
            receivedAt: Date.now(),
            monotonicTime: performance.now()
          });
        }

        if (
          event.type === 'ready' &&
          client.readySeq === null
        ) {
          client.readySeq = client.lastSeq;

          clearTimeout(timeout);
          resolve(client);
        }

      } catch (error) {
        client.errors.push(error.message);
        clearTimeout(timeout);
        reject(error);
      }
    });

    ws.on('error', error => {
      client.errors.push(error.message);
      clearTimeout(timeout);
      reject(error);
    });

    ws.on('close', () => {
      clearTimeout(timeout);

      if (!client.expectedClose) {
        client.errors.push('Unexpected disconnect');

        if (client.readySeq === null) {
          reject(new Error('Closed before ready'));
        }
      }
    });
  });
}

try {
  console.log('\nKRIKBUZZ LIVE - PUBLIC REALTIME TEST');
  console.log(`Target: ${API}\n`);

  // 1. Health check
  const health = await getJSON('/api/health');

  assert.equal(health.status, 'ok');

  console.log('PASS: Public health endpoint');

  // 2. Create 50 simultaneous fan connections
  const match = await getMatch();

  console.log(`Connecting ${CLIENT_COUNT} fans...`);

  const clients = await Promise.all(
    Array.from(
      { length: CLIENT_COUNT },
      () => connect(match.seq)
    )
  );

  console.log(`PASS: ${clients.length} clients connected`);

  // 3. Collect five new consecutive deliveries
  const firstSeq = (await getMatch()).seq + 1;

  const targetSequences = Array.from(
    { length: DELIVERY_COUNT },
    (_, i) => firstSeq + i
  );

  try {
    await waitFor(
        () =>
            clients.every(client =>
            targetSequences.every(seq =>
            client.balls.has(seq)
            )
        ),
        30000,
        'Not all clients received every delivery'
    );
    } catch (error) {

    console.log(
        'Expected sequences:',
        targetSequences
    );

    try {
        const latest = await getMatch();

        console.log(
            'Current server sequence:',
            latest.seq
        );
    } catch (fetchError) {
        console.log(
            'Unable to fetch server sequence:',
            fetchError.cause?.message || fetchError.message
        );
    }

    console.table(
        targetSequences.map(seq => ({
            sequence: seq,
            received: clients.filter(
                client => client.balls.has(seq)
            ).length,
            missing: clients.filter(
                client => !client.balls.has(seq)
            ).length
        }))
    );

    console.table(
        clients
            .map((client, index) => ({
                fan: index + 1,
                readySeq: client.readySeq,
                lastSeq: client.lastSeq,
                received: client.balls.size,
                state: client.ws.readyState,
                errors: client.errors.join(', ')
            }))
            .filter(
                (_, index) =>
                    clients[index].errors.length > 0 ||
                    !targetSequences.every(
                        seq => clients[index].balls.has(seq)
                    )
            )
    );

    throw error;
  }

  let maxLatency = -Infinity;
  let minLatency = Infinity;
  let maxSpread = 0;

  const serverTimestamps = [];

  for (const seq of targetSequences) {
    const deliveries = clients.map(
      client => client.balls.get(seq)
    );

    for (const delivery of deliveries) {
      assert.equal(
        delivery.outcome,
        deliveries[0].outcome
      );

      assert.equal(
        delivery.runs,
        deliveries[0].runs
      );

      const timestamp = Date.parse(delivery.timestamp);

      assert.ok(
        Number.isFinite(timestamp),
        'Invalid delivery timestamp'
      );

      const latency = delivery.receivedAt - timestamp;

      maxLatency = Math.max(maxLatency, latency);
      minLatency = Math.min(minLatency, latency);
    }

    serverTimestamps.push(
      Date.parse(deliveries[0].timestamp)
    );

    const arrivalTimes = deliveries.map(
      delivery => delivery.monotonicTime
    );

    const spread =
      Math.max(...arrivalTimes) -
      Math.min(...arrivalTimes);

    maxSpread = Math.max(maxSpread, spread);

    console.log(
      `Ball #${seq}: 50/50 fans received | ` +
      `arrival spread ${spread.toFixed(2)}ms`
    );
  }

  const totalDeliveries =
    CLIENT_COUNT * DELIVERY_COUNT;

  const intervals = serverTimestamps
    .slice(1)
    .map((timestamp, index) =>
      timestamp - serverTimestamps[index]
    );

  const maxInterval = Math.max(...intervals);

  // 4. Verify delivery reliability and speed

  assert.ok(
    clients.every(client => client.errors.length === 0),
    'Ordering, duplicate or connection errors detected'
  );

  console.log(
    `PASS: All ${totalDeliveries}/${totalDeliveries} ` +
    'expected fan-deliveries received'
  );

  console.log('PASS: No duplicates or sequence gaps');

  console.log(
    `Maximum observed latency: ${maxLatency}ms`
  );

  console.log(
    `Minimum observed latency: ${minLatency}ms`
  );

  console.log(
    `Maximum fan arrival spread: ${maxSpread.toFixed(2)}ms`
  );

  console.log(
    `Maximum simulator interval: ${maxInterval}ms`
  );

  assert.ok(
    minLatency >= 0,
    'Negative latency detected; check clock synchronization'
  );

  assert.ok(
    maxLatency <= 1000,
    `Latency exceeded 1000ms: ${maxLatency}ms`
  );

  assert.ok(
    maxInterval <= 3000,
    `Simulator interval exceeded 3000ms: ${maxInterval}ms`
  );

  console.log('PASS: Observed latency within 1 second');
  console.log('PASS: Simulator interval within 3 seconds');

  // 5. Disconnect one fan

  const disconnected = clients[0];

  disconnected.expectedClose = true;
  disconnected.ws.close();

  await waitFor(
    () => disconnected.ws.readyState === WebSocket.CLOSED,
    10000,
    'Connection did not close'
  );

  const lastSeq = disconnected.lastSeq;

  console.log(
    `Disconnecting fan after ball #${lastSeq}`
  );

  // Wait until at least three further balls exist.

  await waitFor(
    () => clients[1].lastSeq >= lastSeq + 3,
    15000,
    'Three new deliveries were not generated'
  );

  const reconnected = await connect(lastSeq);

  assert.equal(reconnected.errors.length, 0);

  assert.ok(
    reconnected.readySeq >= lastSeq + 3,
    'Missed deliveries were not replayed before ready'
  );

  const expectedReplay = Array.from(
    { length: reconnected.readySeq - lastSeq },
    (_, i) => lastSeq + i + 1
  );

  const receivedReplay = [...reconnected.balls.keys()]
    .filter(seq => seq <= reconnected.readySeq);

  assert.deepEqual(receivedReplay, expectedReplay);

  // 6. Cross-check replay with persistent REST API

  const stored = await getJSON(
    `/api/matches/demo/balls?since=${lastSeq}`
  );

  const storedSequences = stored.balls
    .filter(ball => ball.seq <= reconnected.readySeq)
    .map(ball => ball.seq);

  assert.deepEqual(
    receivedReplay,
    storedSequences
  );

  console.log('PASS: Reconnect replay is complete and ordered');

  console.log(
    `Replayed ${receivedReplay.length} missed deliveries`
  );

  console.log('PASS: WebSocket replay matches stored REST data');

  // 7. Confirm live delivery resumes after replay

  const nextSeq = reconnected.readySeq + 1;

  await waitFor(
    () => reconnected.balls.has(nextSeq),
    10000,
    'Live stream did not resume after replay'
  );

  assert.equal(reconnected.errors.length, 0);

  assert.ok(
    clients.every(client => client.errors.length === 0),
    'A fan encountered an error during reconnect testing'
  );

  console.log('PASS: Live delivery resumed after replay');

  console.log('\nALL PUBLIC REALTIME TESTS PASSED\n');

} catch (error) {
  console.error('\nPUBLIC REALTIME TEST FAILED');
  console.error(error.message);

  process.exitCode = 1;

} finally {
  for (const client of connections) {
    client.expectedClose = true;
    client.ws.terminate();
  }
}