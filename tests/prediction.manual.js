import assert from 'node:assert/strict';

const API = 'http://localhost:4000/api';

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

async function createFan(name, email) {
  const result = await request(
    '/auth/signup',
    'POST',
    {
      name,
      email,
      password: 'LocalTest123!'
    }
  );

  assert.equal(result.status, 201);

  return result.data;
}

const unique = Date.now();

const fan = await createFan(
  'Prediction Test Fan',
  'prediction-' + unique + '@example.com'
);

const secondFan = await createFan(
  'Locking Test Fan',
  'locking-' + unique + '@example.com'
);

let prediction;
let startSeq;

for (let attempt = 0; attempt < 5; attempt++) {

  const match = await request('/matches/demo');

  assert.equal(match.status, 200);
  assert.ok(match.data.predictionTarget);

  startSeq = match.data.seq;

  const target = {
    ...match.data.predictionTarget,
    bucket: '6-10'
  };

  const result = await request(
    '/matches/demo/predictions',
    'POST',
    target,
    fan.token
  );

  if (result.status === 409) {
    continue;
  }

  assert.equal(result.status, 201);

  prediction = result.data.prediction;

  break;
}

assert.ok(prediction, 'Prediction submission failed');

console.log('PASS: Prediction submitted');
console.log('Prediction ID:', prediction.id);

const target = {
  cycle: prediction.cycle,
  innings: prediction.innings,
  over: prediction.over,
  bucket: prediction.bucket
};

const duplicate = await request(
  '/matches/demo/predictions',
  'POST',
  target,
  fan.token
);

assert.equal(duplicate.status, 409);

console.log('PASS: Duplicate prediction blocked');

// Verify authentication requirement.
const unauthorized = await request(
  '/matches/demo/predictions',
  'POST',
  target
);

assert.equal(unauthorized.status, 401);

console.log('PASS: Authentication enforced');

// Verify admin protection.
const forbidden = await request(
  '/matches/demo/simulate',
  'POST',
  {},
  fan.token
);

assert.equal(forbidden.status, 403);

console.log('PASS: Fan cannot simulate deliveries');

console.log('Waiting for over completion...');

const deadline = Date.now() + 90000;

let scored;

while (Date.now() < deadline) {

  const result = await request(
    '/matches/demo/predictions',
    'GET',
    undefined,
    fan.token
  );

  assert.equal(result.status, 200);

  scored = result.data.predictions.find(
    row => row.id === prediction.id
  );

  if (scored && scored.points !== null) {
    break;
  }

  await sleep(1000);
}

assert.ok(
  scored && scored.points !== null,
  'Prediction was not settled'
);

assert.ok([0, 3, 10].includes(scored.points));

const balls = await request(
  '/matches/demo/balls?since=' + startSeq
);

assert.equal(balls.status, 200);

const completed = balls.data.balls
  .map(ball => ball.completedOver)
  .find(over =>
    over &&
    over.cycle === prediction.cycle &&
    over.innings === prediction.innings &&
    over.over === prediction.over
  );

if (scored.actual === 'void') {
  assert.equal(scored.points, 0);
  console.log('PASS: Unplayed over correctly voided');
} else {
  assert.ok(completed, 'Completed over not found');

  assert.equal(scored.actual, completed.bucket);

  const buckets = ['0-5', '6-10', '11+'];

  const distance = Math.abs(
    buckets.indexOf(scored.bucket) -
    buckets.indexOf(completed.bucket)
  );

  const expected = distance === 0
    ? 10
    : distance === 1 ? 3 : 0;

  assert.equal(scored.points, expected);
}

console.log('PASS: Automatic prediction scoring');
console.log('Actual bucket:', scored.actual);
console.log('Points awarded:', scored.points);

// Second fan attempts prediction after completion.
const late = await request(
  '/matches/demo/predictions',
  'POST',
  target,
  secondFan.token
);

assert.equal(late.status, 409);

console.log('PASS: Late prediction blocked');

const leaderboard = await request(
  '/matches/demo/leaderboard'
);

assert.equal(leaderboard.status, 200);

const entry = leaderboard.data.leaderboard.find(
  row => row.userId === fan.user.id
);

assert.ok(entry);
assert.equal(entry.points, scored.points);

console.log('PASS: Leaderboard points verified');

console.log('ALL PREDICTION TESTS PASSED');