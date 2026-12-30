import prisma from '../config/db.js';
import { decodeBallPayload } from '../utils/ballPayload.js';
import {
  askLLM,
  isAIConfigured
} from './client.js';

// Batching configuration
const BATCH_SIZE = 12;
const BATCH_WAIT_MS = 15000;

const configuredInterval = Number(
  process.env.COMMENTARY_INTERVAL_MS || 300000
);

const COMMENTARY_INTERVAL_MS =
  Number.isFinite(configuredInterval)
    ? Math.max(60000, configuredInterval)
    : 300000;

let nextRequestAt = 0;

const MAX_PENDING = 300;
const MAX_CACHE = 5000;
const MAX_ATTEMPTS = 2;

const queue = [];
const cache = new Map();

let running = false;
let timer = null;
let timerAt = 0;
let cooldownUntil = 0;
let cacheLoaded = false;

// Only factually valid commentary options.
const descriptions = {
  '0': [
    'Dot ball! No run scored.',
    'A scoreless delivery.',
    'No addition to the total.'
  ],

  '1': [
    'A single taken.',
    'One run added to the score.',
    'The batter collects a single.'
  ],

  '2': [
    'Two runs added.',
    'The batter collects a pair.',
    'Two runs for the batting side.'
  ],

  '3': [
    'Three runs taken.',
    'The batter collects three.',
    'Three more runs on the board.'
  ],

  '4': [
    'Four runs!',
    'A boundary worth four!',
    'Four more for the batting side.'
  ],

  '6': [
    'Six runs!',
    'Maximum! Six added.',
    'The batter collects six.'
  ],

  W: [
    'WICKET! The batter is dismissed.',
    'A breakthrough for the bowling side!',
    'A wicket for the bowling side.'
  ],

  WD: [
    'Wide ball. One extra added.',
    'The batting side receives a wide.',
    'One extra for the wide delivery.'
  ],

  NB: [
    'No-ball! One extra added.',
    'An extra run from the no-ball.',
    'No-ball called. One extra.'
  ]
};

function commentaryOptions(ball) {

  const options =
    descriptions[ball.outcome] || [];

  const lead =
    `${ball.bowler} to ${ball.batter}: `;

  return options.map(
    description => lead + description
  );
}

// Cache only the same factual delivery context.
function cacheKey(ball) {

  return JSON.stringify([
    ball.matchId,
    ball.batter,
    ball.bowler,
    ball.outcome,
    ball.runs,
    ball.extras ?? null,
    ball.wicket
  ]);
}

function addToCache(key, commentary) {

  cache.delete(key);

  cache.set(key, commentary);

  if (cache.size > MAX_CACHE) {

    const oldestKey =
      cache.keys().next().value;

    cache.delete(oldestKey);
  }
}

// Recover previously AI-selected commentary.
async function loadCache() {

  if (cacheLoaded) return;

  cacheLoaded = true;

  try {

    const previous = await prisma.ball.findMany({
      where: {
        matchId: 'demo',
        commentarySource: 'ai'
      },

      orderBy: {
        seq: 'desc'
      },

      take: 500,

      select: {
        payload: true,
        commentary: true
      }
    });

    for (const row of previous.reverse()) {

      const ball = decodeBallPayload(row.payload);

      const options = commentaryOptions(ball);

      // Never reuse an unvalidated commentary line.
      if (options.includes(row.commentary)) {

        addToCache(
          cacheKey(ball),
          row.commentary
        );
      }
    }

    console.log(
      `[AI] Recovered ${cache.size} cached contexts`
    );

  } catch (error) {

    console.warn(
      '[AI] Cache recovery failed:',
      error.message
    );
  }
}

async function saveCommentary(
  job,
  commentary,
  cached = false
) {

  const { ball, onUpdate } = job;

  await prisma.ball.update({
    where: {
      matchId_seq: {
        matchId: ball.matchId,
        seq: ball.seq
      }
    },

    data: {
      commentary,
      commentarySource: 'ai'
    }
  });

  onUpdate({
    type: 'commentary',
    matchId: ball.matchId,
    seq: ball.seq,
    commentary,
    commentarySource: 'ai',

    commentaryMode:
      cached ? 'cached' : 'generated'
  });
}

function trimQueue() {

  if (queue.length > MAX_PENDING) {

    const excess =
      queue.length - MAX_PENDING;

    queue.splice(0, excess);

    console.warn(
      `[AI] ${excess} queued deliveries retain fallback commentary`
    );
  }
}

function schedule(delay) {

  if (running || queue.length === 0) {
    return;
  }

  const safeDelay = Math.max(
    0,
    Math.min(delay, 2147483647)
  );

  const dueAt = Date.now() + safeDelay;

  if (timer && timerAt <= dueAt) {
    return;
  }

  if (timer) {
    clearTimeout(timer);
  }

  timerAt = dueAt;

  timer = setTimeout(() => {

    timer = null;

    processQueue().catch(error => {

      console.error(
        '[AI] Worker failure:',
        error.message
      );
    });

  }, safeDelay);
}

function scheduleNext() {

  if (running || !queue.length) {
    return;
  }

  // Cached commentary works even during API cooldown.
  if (
    queue.some(job =>
      cache.has(job.key)
    )
  ) {

    schedule(0);
    return;
  }

  const availableAt = Math.max(
    cooldownUntil,
    nextRequestAt
  );

  if (Date.now() < availableAt) {

    schedule(
      availableAt - Date.now()
    );

    return;
  }

  if (queue.length >= BATCH_SIZE) {

    schedule(0);
    return;
  }

  const waitingTime =
    Date.now() - queue[0].queuedAt;

  schedule(
    Math.max(
      0,
      BATCH_WAIT_MS - waitingTime
    )
  );
}

async function safelySave(
  job,
  commentary,
  cached
) {

  try {

    await saveCommentary(
      job,
      commentary,
      cached
    );

  } catch (error) {

    console.warn(
      `[AI] Unable to save commentary for ball ${
        job.ball.seq
      }: ${error.message}`
    );

    // Persisted fallback remains available.
  }
}

async function generateBatch(batch) {

  // Group identical factual contexts.
  const groups = new Map();

  for (const job of batch) {

    if (!groups.has(job.key)) {
      groups.set(job.key, []);
    }

    groups.get(job.key).push(job);
  }

  const unique = [...groups.values()];

  const result = await askLLM(
    `You are a live cricket commentator.

     For every supplied delivery, select
     one accurate commentary option.

     The options for each outcome are
     ordered A, B and C.

     Use only the supplied facts.
     Do not invent events or statistics.

     Return one letter per delivery,
     in the same order.
     Return only A, B or C characters,
     without explanations.`,

    {
      options: descriptions,

      deliveries: unique.map(group => {

        const ball = group[0].ball;

        return {
          batter: ball.batter,
          bowler: ball.bowler,
          outcome: ball.outcome,
          runs: ball.runs,
          extras: ball.extras ?? null,
          wicket: ball.wicket
        };
      })
    },

    {
      timeoutMs: 20000,
      retries: 1,
      purpose: 'commentary'
    }
  );

  const selections = result
    .trim()
    .toUpperCase()
    .replace(/[\s,]+/g, '');

  if (
    !/^[ABC]+$/.test(selections) ||
    selections.length !== unique.length
  ) {

    throw new Error(
      'Invalid AI batch commentary response'
    );
  }

  for (
    let index = 0;
    index < unique.length;
    index++
  ) {

    const group = unique[index];

    const job = group[0];

    const options =
      commentaryOptions(job.ball);

    const optionIndex = {
      A: 0,
      B: 1,
      C: 2
    }[selections[index]];

    const commentary =
      options[optionIndex];

    if (!commentary) {
      continue;
    }

    addToCache(
      job.key,
      commentary
    );

    for (let i = 0; i < group.length; i++) {

      await safelySave(
        group[i],
        commentary,
        i > 0
      );
    }
  }

  console.log(
    `[AI] Batch completed: ${batch.length} deliveries, ` +
    `${unique.length} unique contexts`
  );
}

async function processQueue() {

  if (running) return;

  running = true;

  try {

    await loadCache();

    // Process cache hits without consuming API quota.
    const cachedJobs = [];

    for (
      let index = queue.length - 1;
      index >= 0 &&
      cachedJobs.length < BATCH_SIZE;
      index--
    ) {

      const job = queue[index];

      if (cache.has(job.key)) {

        cachedJobs.push(job);

        queue.splice(index, 1);
      }
    }

    cachedJobs.reverse();

    for (const job of cachedJobs) {

      await safelySave(
        job,
        cache.get(job.key),
        true
      );
    }

    if (cachedJobs.length) {

      console.log(
        `[AI] Reused ${cachedJobs.length} cached commentaries`
      );
    }

    // Respect provider cooldown and request interval.
    if (
      Date.now() <
      Math.max(cooldownUntil, nextRequestAt)
    ) {

      return;
    }

    if (!queue.length) return;

    // Prioritize the most recent deliveries.
    const batch = queue.splice(
      Math.max(0, queue.length - BATCH_SIZE),
      BATCH_SIZE
    );

    try {

      nextRequestAt =
        Date.now() + COMMENTARY_INTERVAL_MS;

      await generateBatch(batch);

    } catch (error) {

      if (error.status === 429) {

        const delay = Math.max(
          30000,
          error.retryAfterMs || 0
        );

        cooldownUntil =
          Date.now() + delay;

        // Preserve queued deliveries for recovery.
        queue.unshift(
          ...batch.filter(
            job => ++job.attempts < MAX_ATTEMPTS
          )
        );

        trimQueue();

        console.warn(
          `[AI] Rate limited. Cooling down for ${
            Math.ceil(delay / 1000)
          } seconds`
        );

        console.warn(
          '[AI] Remaining requests:',
          error.remainingRequests ?? 'unknown',
          '| Remaining tokens:',
          error.remainingTokens ?? 'unknown'
        );

      } else {

        const retryableJobs = [];

        for (const job of batch) {

          job.attempts++;

          if (job.attempts < MAX_ATTEMPTS) {

            retryableJobs.push(job);
          }
        }

        queue.unshift(...retryableJobs);

        trimQueue();

        cooldownUntil =
          Date.now() + 5000;

        console.warn(
          '[AI] Batch failed:',
          error.message
        );
      }
    }

  } finally {

    running = false;

    scheduleNext();
  }
}

export function queueCommentary(ball, onUpdate) {

  if (!isAIConfigured()) return;

  const options = commentaryOptions(ball);

  if (options.length !== 3) return;

  queue.push({
    ball,
    onUpdate,
    key: cacheKey(ball),
    queuedAt: Date.now(),
    attempts: 0
  });

  trimQueue();

  scheduleNext();
}