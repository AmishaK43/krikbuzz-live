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
      const receivedAt = Date.now();
      const monotonicTime = performance.now();

      try {
        const event = JSON.parse(raw.toString());

        if (event.type === 'ball') {
          if (!Number.isInteger(event.seq)) {
            client.errors.push(
              'Invalid sequence number'
            );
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
            receivedAt,
            monotonicTime
          });
        }

        if (
          event.type === 'ready' &&
          client.readySeq === null
        ) {
          client.readySeq = client.lastSeq;

          if (event.seq !== client.lastSeq) {
            client.errors.push(
              'Ready sequence does not match replay cursor'
            );
          }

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

    ws.on('close', (code, reason) => {
      clearTimeout(timeout);

      if (!client.expectedClose) {
        client.errors.push(
          `Unexpected disconnect: code=${code}, reason=${
            reason.toString() || 'none'
          }`
        );

        if (client.readySeq === null) {
          reject(new Error('Closed before ready'));
        }
      }
    });
  });
}

try {
  console.log(
    '\nKRIKBUZZ LIVE - PUBLIC REALTIME TEST'
  );

  console.log(`Target: ${API}\n`);

  // STEP 1: Health check

  const health = await getJSON('/api/health');

  assert.equal(health.status, 'ok');

  console.log('PASS: Public health endpoint');

  // STEP 2: Connect 50 simultaneous fans

  const match = await getMatch();

  console.log(`Connecting ${CLIENT_COUNT} fans...`);

  const clients = await Promise.all(
    Array.from(
      { length: CLIENT_COUNT },
      () => connect(match.seq)
    )
  );

  console.log(
    `PASS: ${clients.length} clients connected`
  );

  // STEP 3: Collect consecutive live deliveries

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
        fetchError.cause?.message ||
        fetchError.message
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
            !targetSequences.every(seq =>
              clients[index].balls.has(seq)
            )
        )
    );

    throw error;
  }

  // STEP 4: Measure delivery performance

  let maxLatency = -Infinity;
  let minLatency = Infinity;
  let maxSpread = 0;

  const serverTimestamps = [];
  const performanceResults = [];

  for (const seq of targetSequences) {
    const deliveries = clients.map(
      client => client.balls.get(seq)
    );

    const ballLatencies = [];

    for (const delivery of deliveries) {
      assert.equal(
        delivery.outcome,
        deliveries[0].outcome
      );

      assert.equal(
        delivery.runs,
        deliveries[0].runs
      );

      const timestamp = Date.parse(
        delivery.timestamp
      );

      assert.ok(
        Number.isFinite(timestamp),
        'Invalid delivery timestamp'
      );

      const latency =
        delivery.receivedAt - timestamp;

      ballLatencies.push(latency);

      maxLatency = Math.max(
        maxLatency,
        latency
      );

      minLatency = Math.min(
        minLatency,
        latency
      );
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

    maxSpread = Math.max(
      maxSpread,
      spread
    );

    performanceResults.push({
      ball: seq,
      delivered: `${deliveries.length}/${CLIENT_COUNT}`,
      minLatency: `${Math.min(...ballLatencies)}ms`,
      maxLatency: `${Math.max(...ballLatencies)}ms`,
      arrivalSpread: `${spread.toFixed(2)}ms`
    });

    console.log(
      `Ball #${seq}: ${deliveries.length}/${CLIENT_COUNT} ` +
      `fans received | arrival spread ` +
      `${spread.toFixed(2)}ms`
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

  assert.ok(
    clients.every(client =>
      client.errors.length === 0
    ),
    'Ordering, duplicate or connection errors detected'
  );

  console.log(
    `PASS: All ${totalDeliveries}/${totalDeliveries} ` +
    'expected fan-deliveries received'
  );

  console.log(
    'PASS: No duplicates or sequence gaps'
  );

  console.log('\nPerformance report:');

  console.table(performanceResults);

  console.log(
    `Maximum observed latency: ${maxLatency}ms`
  );

  console.log(
    `Minimum observed latency: ${minLatency}ms`
  );

  console.log(
    `Maximum fan arrival spread: ${
      maxSpread.toFixed(2)
    }ms`
  );

  console.log(
    `Maximum simulator interval: ${maxInterval}ms`
  );

  // STEP 5: Disconnect one fan

  // Timing checks are deferred until reconnect
  // testing is complete.

  const disconnected = clients[0];

  disconnected.expectedClose = true;

  disconnected.ws.close();

  await waitFor(
    () =>
      disconnected.ws.readyState === WebSocket.CLOSED,
    10000,
    'Connection did not close'
  );

  const lastSeq = disconnected.lastSeq;

  console.log(
    `\nDisconnected fan after ball #${lastSeq}`
  );

  // Wait for at least three additional deliveries.

  await waitFor(
    () => clients[1].lastSeq >= lastSeq + 3,
    15000,
    'Three new deliveries were not generated'
  );

  const reconnected = await connect(lastSeq);

  assert.equal(
    reconnected.errors.length,
    0
  );

  assert.ok(
    reconnected.readySeq >= lastSeq + 3,
    'Missed deliveries were not replayed before ready'
  );

  const expectedReplay = Array.from(
    {
      length: reconnected.readySeq - lastSeq
    },
    (_, i) => lastSeq + i + 1
  );

  const receivedReplay = [
    ...reconnected.balls.keys()
  ].filter(
    seq => seq <= reconnected.readySeq
  );

  assert.deepEqual(
    receivedReplay,
    expectedReplay
  );

  // STEP 6: Compare replay against stored REST data

  const stored = await getJSON(
    `/api/matches/demo/balls?since=${lastSeq}`
  );

  const storedSequences = stored.balls
    .filter(
      ball => ball.seq <= reconnected.readySeq
    )
    .map(ball => ball.seq);

  assert.deepEqual(
    receivedReplay,
    storedSequences
  );

  console.log(
    'PASS: Reconnect replay is complete and ordered'
  );

  console.log(
    `Replayed ${receivedReplay.length} missed deliveries`
  );

  console.log(
    'PASS: WebSocket replay matches stored REST data'
  );

  // STEP 7: Verify live delivery resumes

  const nextSeq = reconnected.readySeq + 1;

  await waitFor(
    () => reconnected.balls.has(nextSeq),
    10000,
    'Live stream did not resume after replay'
  );

  assert.equal(
    reconnected.errors.length,
    0
  );

  assert.ok(
    clients.every(
      client => client.errors.length === 0
    ),
    'A fan encountered an error during reconnect testing'
  );

  console.log(
    'PASS: Live delivery resumed after replay'
  );

  // STEP 8: Final performance verdict

  console.log('\nFINAL PERFORMANCE VERDICT');

  const failures = [];

  if (minLatency < 0) {
    failures.push(
      'Negative latency detected; check clock synchronization'
    );

    console.log(
      'FAIL: Clock synchronization check'
    );

  } else {
    console.log(
      'PASS: No negative observed latency'
    );
  }

  if (maxLatency > 1000) {
    failures.push(
      `Latency exceeded 1000ms: ${maxLatency}ms`
    );

    console.log(
      `FAIL: Latency target (${maxLatency}ms)`
    );

  } else {
    console.log(
      'PASS: Observed latency within 1 second'
    );
  }

  if (maxInterval > 3000 || intervals.some(ms => ms < 0)) {
    failures.push(
      `Invalid simulator interval. Maximum: ${maxInterval}ms`
    );

    console.log(
      `FAIL: Simulator interval (${maxInterval}ms)`
    );

  } else {
    console.log(
      'PASS: Simulator interval within 3 seconds'
    );
  }

  assert.equal(
    failures.length,
    0,
    failures.join('; ')
  );

  console.log(
    '\nALL PUBLIC REALTIME TESTS PASSED\n'
  );

} catch (error) {
  console.error(
    '\nPUBLIC REALTIME TEST FAILED'
  );

  console.error(error.message);

  if (error.cause) {
    console.error(error.cause.message);
  }

  process.exitCode = 1;

} finally {
  for (const client of connections) {
    client.expectedClose = true;
    client.ws.terminate();
  }
}