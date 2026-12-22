import { EventEmitter } from 'node:events';
import prisma from '../config/db.js';

import {
  initialState,
  applyBall,
  getScoreboard
} from '../engine/cricket.js';

import { TEAMS, MAX_OVERS } from '../engine/teams.js';

export const matchEvents = new EventEmitter();

let deliveryQueue = Promise.resolve();

export async function initializeDemoMatch() {
  return prisma.match.upsert({
    where: { id: 'demo' },
    update: {},
    create: {
      id: 'demo',
      seq: 0,
      state: initialState()
    }
  });
}

export function formatMatch(match) {
  return {
    id: match.id,
    name: 'Mumbai Meteors vs Delhi Dynamos',
    status: 'live',
    format: '5-over demo',
    maxOvers: MAX_OVERS,
    seq: match.seq,
    teams: TEAMS.map(({ name, short, color }) => ({
      name,
      short,
      color
    })),
    scoreboard: getScoreboard(match.state)
  };
}

export function formatBall(ball) {
  return {
    ...ball.payload,
    commentary: ball.commentary,
    timestamp: ball.createdAt.toISOString()
  };
}

function createCommentary(event) {
  const descriptions = {
    '0': 'Dot ball. No run.',
    '1': 'A single taken.',
    '2': 'Two runs added.',
    '3': 'Three runs added.',
    '4': 'Four runs!',
    '6': 'Six runs!',
    W: 'Wicket! The batter is dismissed.',
    WD: 'Wide ball. One extra.',
    NB: 'No-ball. One extra.'
  };

  return `${event.bowler} to ${event.batter}: ${
    descriptions[event.outcome]
  }`;
}

async function persistBall(matchId, outcome) {
  const ball = await prisma.$transaction(async (tx) => {

    // Lock the match row before allocating a sequence.
    await tx.$queryRaw`
      SELECT id FROM "Match"
      WHERE id = ${matchId}
      FOR UPDATE
    `;

    const match = await tx.match.findUnique({
      where: { id: matchId }
    });

    if (!match) {
      const error = new Error('Match not found');
      error.status = 404;
      throw error;
    }

    const nextSeq = match.seq + 1;

    const { state, event } = applyBall(
      match.state,
      nextSeq,
      outcome
    );

    const commentary = createCommentary(event);

    const storedBall = await tx.ball.create({
      data: {
        matchId,
        seq: nextSeq,
        cycle: event.cycle,
        innings: event.innings,
        over: event.over,
        payload: event,
        commentary
      }
    });

    await tx.match.update({
      where: { id: matchId },
      data: {
        seq: nextSeq,
        state
      }
    });

    return storedBall;
  });

  const event = formatBall(ball);

  // Broadcast only after database commit.
  matchEvents.emit('ball', event);

  return event;
}

export function simulateBall(
  matchId = 'demo',
  outcome
) {
  const task = deliveryQueue.then(
    () => persistBall(matchId, outcome)
  );

  deliveryQueue = task.catch(() => {});

  return task;
}