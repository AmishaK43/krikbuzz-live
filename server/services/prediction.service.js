import prisma from '../config/db.js';

import {
  getPredictionTarget,
  predictionPoints
} from '../engine/cricket.js';

function createError(status, message) {
  return Object.assign(
    new Error(message),
    { status }
  );
}

export async function submitPrediction(
  matchId,
  userId,
  prediction
) {
  const { innings, over, bucket, cycle } = prediction;

  return prisma.$transaction(async tx => {

    // The same lock used by the simulator.
    await tx.$queryRaw`
      SELECT id FROM "Match"
      WHERE id = ${matchId}
      FOR UPDATE
    `;

    const match = await tx.match.findUnique({
      where: { id: matchId }
    });

    if (!match) {
      throw createError(404, 'Match not found');
    }

    const target = getPredictionTarget(match.state);

    if (
      innings !== target.innings ||
      over !== target.over ||
      (cycle !== undefined && cycle !== target.cycle)
    ) {
      throw createError(
        409,
        'Prediction is locked or not open'
      );
    }

    try {
      return await tx.prediction.create({
        data: {
          matchId,
          userId,
          cycle: target.cycle,
          innings,
          over,
          bucket
        }
      });

    } catch (error) {
      if (error.code === 'P2002') {
        throw createError(
          409,
          'You have already predicted this over'
        );
      }

      throw error;
    }
  });
}

export async function settlePredictions(
  tx,
  matchId,
  completedOver,
  inningsEnded
) {
  if (!completedOver) return;

  const filter = {
    matchId,
    cycle: completedOver.cycle,
    innings: completedOver.innings,
    over: completedOver.over,
    points: null
  };

  const buckets = ['0-5', '6-10', '11+'];

  for (const bucket of buckets) {

    await tx.prediction.updateMany({
      where: {
        ...filter,
        bucket
      },
      data: {
        points: predictionPoints(
          bucket,
          completedOver.bucket
        ),
        actual: completedOver.bucket
      }
    });
  }

  // Void predictions for overs that never occur.
  if (inningsEnded) {
    await tx.prediction.updateMany({
      where: {
        matchId,
        cycle: completedOver.cycle,
        innings: completedOver.innings,
        over: { gt: completedOver.over },
        points: null
      },
      data: {
        points: 0,
        actual: 'void'
      }
    });
  }
}

export async function getLeaderboard(matchId) {
  const groups = await prisma.prediction.groupBy({
    by: ['userId'],
    where: { matchId },
    _sum: { points: true },
    _count: { _all: true }
  });

  const users = await prisma.user.findMany({
    where: {
      id: {
        in: groups.map(row => row.userId)
      }
    },
    select: {
      id: true,
      name: true
    }
  });

  const names = new Map(
    users.map(user => [user.id, user.name])
  );

  return groups
    .map(row => ({
      userId: row.userId,
      name: names.get(row.userId),
      points: row._sum.points ?? 0,
      predictions: row._count._all
    }))
    .sort((a, b) =>
      b.points - a.points ||
      a.userId.localeCompare(b.userId)
    )
    .map((row, index) => ({
      rank: index + 1,
      ...row
    }));
}