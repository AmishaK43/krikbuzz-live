import prisma from '../config/db.js';
import {
  askLLM,
  isAIConfigured
} from './client.js';

const queue = [];

const MAX_CONCURRENT = 5;
const MAX_PENDING = 50;

let active = 0;
let cooldownUntil = 0;

function commentaryOptions(ball) {
  const lead = `${ball.bowler} to ${ball.batter}: `;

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
      'Another two for the batting side.'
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
      'Another wicket falls.'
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

  return descriptions[ball.outcome].map(
    description => lead + description
  );
}

async function generateCommentary(ball, onUpdate) {

  const options = commentaryOptions(ball);

  const response = await askLLM(
    `You are a live cricket commentator.

     Select the most engaging accurate
     commentary option for this delivery.

     Use only the supplied delivery data.

     Do not invent shots, records, player
     statistics or match events.

     Return exactly A, B or C.`,
    {
      delivery: {
        batter: ball.batter,
        bowler: ball.bowler,
        outcome: ball.outcome,
        runs: ball.runs,
        extras: ball.extras,
        wicket: ball.wicket
      },
      options: {
        A: options[0],
        B: options[1],
        C: options[2]
      }
    },
    {
      timeoutMs: 12000,
      retries: 0
    }
  );

  const selected = {
    A: options[0],
    B: options[1],
    C: options[2]
  }[response];

  if (!selected) {
    throw new Error('Invalid commentary response');
  }

  await prisma.ball.update({
    where: {
      matchId_seq: {
        matchId: ball.matchId,
        seq: ball.seq
      }
    },
    data: {
      commentary: selected,
      commentarySource: 'ai'
    }
  });

  onUpdate({
    type: 'commentary',
    matchId: ball.matchId,
    seq: ball.seq,
    commentary: selected,
    commentarySource: 'ai'
  });
}

function processQueue() {

  while (
    active < MAX_CONCURRENT &&
    queue.length > 0
  ) {

    const { ball, onUpdate } = queue.shift();

    if (Date.now() < cooldownUntil) {
      continue;
    }

    active++;

    generateCommentary(ball, onUpdate)
      .catch(error => {

        console.warn(
          'Commentary fallback for ball',
          ball.seq,
          error.message
        );

        if (error.status === 429) {
          cooldownUntil = Date.now() + 30000;
        }

      })
      .finally(() => {
        active--;
        processQueue();
      });
  }
}

export function queueCommentary(ball, onUpdate) {

  if (!isAIConfigured()) return;

  if (queue.length >= MAX_PENDING) return;

  queue.push({ ball, onUpdate });

  setImmediate(processQueue);
}