import { EventEmitter } from 'node:events';
import prisma from '../config/db.js';
import { queueCommentary } from '../ai/commentary.js';
import { generateInningsSummary } from '../ai/summary.js';
import {
  queueWicketNotification
} from './push.service.js';
import {
  initialState,
  applyBall,
  getScoreboard,
  getPredictionTarget
} from '../engine/cricket.js';
import {
  settlePredictions,
  getLeaderboard
} from './prediction.service.js';
import {
  encodeBallPayload,
  decodeBallPayload
} from '../utils/ballPayload.js';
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
    scoreboard: getScoreboard(match.state),
    predictionTarget: getPredictionTarget(match.state)
  };
}

export function formatBall(ball) {
  return {
    ...decodeBallPayload(ball.payload),
    commentary: ball.commentary,
    commentarySource: ball.commentarySource,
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
  const transactionStarted = performance.now();
  const ball = await prisma.$transaction(async (tx) => {

    // Lock the match row before allocating a sequence.
    const rows = await tx.$queryRaw`
      SELECT id, seq, state
      FROM "Match"
      WHERE id = ${matchId}
      FOR UPDATE
    `;

    const match = rows[0];

    if (!match) {
      const error = new Error('Match not found');
      error.status = 404;
      throw error;
    }

    const nextSeq = match.seq + 1;

    const { state, event, completedOver } = applyBall(
      match.state,
      nextSeq,
      outcome
    );

    event.predictionTarget = getPredictionTarget(state);

    const commentary = createCommentary(event);

    const storedBall = await tx.ball.create({
      data: {
        matchId,
        seq: nextSeq,
        cycle: event.cycle,
        innings: event.innings,
        over: event.over,
        payload: encodeBallPayload(event),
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
    await settlePredictions(
      tx,
      matchId,
      completedOver,
      event.inningsEnded
    );
    return storedBall;
  });

  const transactionMs =
    performance.now() - transactionStarted;

  const event = formatBall(ball);

  const broadcastStarted = performance.now();

  // Broadcast only after database commit.
  matchEvents.emit('ball', event);

  const broadcastMs =
    performance.now() - broadcastStarted;

  if (
    event.seq % 10 === 0 ||
    transactionMs > 100 ||
    broadcastMs > 50
  ) {
    console.log(
      `[PERF] Ball ${event.seq} | ` +
      `Transaction: ${transactionMs.toFixed(2)}ms | ` +
      `Fan-out: ${broadcastMs.toFixed(2)}ms`
    );
  }
  queueCommentary(event, update => {
    matchEvents.emit('commentary', update);
  });
  if (event.wicket) {
    queueWicketNotification(event);
  }
  if (event.completedOver) {
    getLeaderboard(matchId)
      .then(leaderboard => {
        matchEvents.emit('leaderboard', {
          type: 'leaderboard',
          matchId,
          seq: event.seq,
          leaderboard
        });
      })
      .catch(console.error);
  }
  if (event.inningsEnded) {
    generateInningsSummary(
      matchId,
      event.cycle,
      event.innings
    )
      .then(summary => {
        if (!summary) return;

        matchEvents.emit('summary', {
          type: 'summary',
          matchId,
          summary
        });
      })
      .catch(error => {
        console.error(
          '[SUMMARY] Generation failed:',
          error.message
        );
      });
  }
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