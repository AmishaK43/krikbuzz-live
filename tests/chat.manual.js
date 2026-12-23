import assert from 'node:assert/strict';
import WebSocket from 'ws';

const API = 'http://localhost:4000/api';
const WS = 'ws://localhost:4000/ws';

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

async function request(path, method = 'GET', body, token) {
  const response = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && {
        Authorization: 'Bearer ' + token
      })
    },
    ...(body !== undefined && {
      body: JSON.stringify(body)
    })
  });

  return {
    status: response.status,
    data: await response.json()
  };
}

async function createFan(name) {
  const result = await request(
    '/auth/signup',
    'POST',
    {
      name,
      email: name + '-' + Date.now() + '@example.com',
      password: 'LocalTest123!'
    }
  );

  assert.equal(result.status, 201);

  return result.data;
}

function sendChat(token, text) {
  return request(
    '/matches/demo/chat',
    'POST',
    { text },
    token
  );
}

const fan = await createFan('chat-fan');
const spamFan = await createFan('rate-test');
const abuseFan = await createFan('moderation-test');

const match = await request('/matches/demo');

assert.equal(match.status, 200);

const ws = new WebSocket(
  WS + '?matchId=demo&since=' + match.data.seq
);

const events = [];

try {

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('WebSocket connection timed out'));
    }, 10000);

    ws.on('message', raw => {
      const event = JSON.parse(raw.toString());

      if (event.type === 'chat') {
        events.push(event);
      }

      if (event.type === 'ready') {
        clearTimeout(timeout);
        resolve();
      }
    });

    ws.on('error', error => {
      clearTimeout(timeout);
      reject(error);
    });
  });

  // Test 1: Unauthenticated chat
  const unauthorized = await sendChat(
    undefined,
    'Great match!'
  );

  assert.equal(unauthorized.status, 401);

  console.log('PASS: Authentication enforced');

  // Test 2: Normal message
  const normal = await sendChat(
    fan.token,
    'Great batting performance! What a match!'
  );

  assert.equal(
    normal.status,
    201,
    JSON.stringify(normal.data)
  );

  console.log('PASS: Normal message accepted');

  // Test 3: Realtime delivery
  const deadline = Date.now() + 2000;

  while (!events.some(event =>
    event.message.id === normal.data.message.id
  )) {
    if (Date.now() > deadline) {
      throw new Error('Realtime chat delivery failed');
    }

    await sleep(50);
  }

  console.log('PASS: Realtime chat delivery');

  // Test 4: Persistent storage
  const history = await request('/matches/demo/chat');

  assert.equal(history.status, 200);

  assert.ok(
    history.data.messages.some(message =>
      message.id === normal.data.message.id
    )
  );

  console.log('PASS: Chat persisted in database');

  // Test 5: Local moderation
  const abusive = await sendChat(
    abuseFan.token,
    'You are an idiot'
  );

  assert.equal(abusive.status, 422);

  console.log('PASS: Local abuse filter');

  // Test 6: AI-based contextual moderation
  const contextual = await sendChat(
    abuseFan.token,
    'Everyone should mock you until you leave this chat forever.'
  );

  assert.equal(
    contextual.status,
    422,
    JSON.stringify(contextual.data)
  );

  console.log('PASS: AI contextual moderation');

  // Test 7: Six simultaneous message attempts
  const results = await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      sendChat(
        spamFan.token,
        'Exciting match! Message ' + (i + 1)
      )
    )
  );

  console.log(
    'Rate limit statuses:',
    results.map(result => result.status)
  );

  assert.equal(
    results.filter(r => r.status === 201).length,
    5
  );

  assert.equal(
    results.filter(r => r.status === 429).length,
    1
  );

  console.log('PASS: Redis rate limiting');

  // Test 8: Recovery after rate-limit window
  await sleep(10500);

  const recovery = await sendChat(
    spamFan.token,
    'Enjoying the match!'
  );

  assert.equal(recovery.status, 201);

  console.log('PASS: Rate limit recovery');

  console.log('ALL CHAT TESTS PASSED');

} finally {
  ws.terminate();
}