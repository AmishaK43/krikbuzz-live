import prisma from '../config/db.js';
import { decodeBallPayload } from '../utils/ballPayload.js';
import {
  askLLM,
  isAIConfigured
} from './client.js';

import { TEAMS } from '../engine/teams.js';

export async function generateInningsSummary(
  matchId,
  cycle,
  innings
) {
  const existing = await prisma.inningsSummary.findUnique({
    where: {
      matchId_cycle_innings: {
        matchId,
        cycle,
        innings
      }
    }
  });

  if (existing) return existing;

  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      cycle,
      innings
    },
    orderBy: {
      seq: 'asc'
    }
  });

  if (!balls.length) return null;

  const lastBall = decodeBallPayload(
    balls[balls.length - 1].payload
  );

  if (!lastBall.inningsEnded) return null;

  const events = balls.map(ball =>
    decodeBallPayload(ball.payload)
  );

  const team = TEAMS[innings - 1].name;

  const runs = events.reduce(
    (total, ball) => total + ball.runs,
    0
  );

  const wickets = events.filter(
    ball => ball.wicket
  ).length;

  const legalBalls = events.filter(
    ball => ball.legal
  ).length;

  const fours = events.filter(
    ball => ball.outcome === '4'
  ).length;

  const sixes = events.filter(
    ball => ball.outcome === '6'
  ).length;

  const overs =
    `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

  const runRate = legalBalls
    ? Number((runs * 6 / legalBalls).toFixed(2))
    : 0;

  const batters = {};

  for (const ball of events) {
    if (!ball.batter) continue;

    batters[ball.batter] =
      (batters[ball.batter] || 0) +
      (ball.batRuns || 0);
  }

  const topBatter = Object.entries(batters)
    .sort((a, b) => b[1] - a[1])[0];

  const stats = {
    team,
    cycle,
    innings,
    runs,
    wickets,
    overs,
    runRate,
    fours,
    sixes,
    topScorer: topBatter
      ? {
          name: topBatter[0],
          runs: topBatter[1]
        }
      : null
  };

  let summary =
    `${team} completed innings ${innings} ` +
    `with ${runs}/${wickets} in ${overs} overs, ` +
    `at a run rate of ${runRate.toFixed(2)}.`;

  let highlights = [
    topBatter
      ? `${topBatter[0]} scored ${topBatter[1]} runs.`
      : `${team} scored ${runs} runs.`,

    `The innings included ${fours} fours and ${sixes} sixes.`,

    `${wickets} wickets fell during the innings.`
  ];

  let source = 'fallback';

  if (isAIConfigured()) {
    try {
      const response = await askLLM(
        `You are a professional cricket analyst.

        Summarize the completed innings using
        only the supplied statistics.

        Do not invent player names, records,
        scores, shots or match events.

        Return valid JSON only in this format:

        {
          "summary": "Two concise sentences",
          "highlights": [
            "First highlight",
            "Second highlight",
            "Third highlight"
          ]
        }`,
        stats,
        {
          timeoutMs: 15000,
          retries: 0
        }
      );

      const parsed = JSON.parse(
        response
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/, '')
          .trim()
      );

      if (
        typeof parsed.summary === 'string' &&
        parsed.summary.trim().length > 0 &&
        parsed.summary.length <= 600 &&
        Array.isArray(parsed.highlights) &&
        parsed.highlights.length === 3 &&
        parsed.highlights.every(
          item =>
            typeof item === 'string' &&
            item.trim().length > 0 &&
            item.length <= 250
        )
      ) {
        summary = parsed.summary;
        highlights = parsed.highlights;
        source = 'ai';
      }

    } catch (error) {
      console.warn(
        '[SUMMARY] AI fallback:',
        error.message
      );
    }
  }

  const result = await prisma.inningsSummary.upsert({
    where: {
      matchId_cycle_innings: {
        matchId,
        cycle,
        innings
      }
    },
    update: {},
    create: {
      matchId,
      cycle,
      innings,
      summary,
      highlights,
      source
    }
  });

  console.log(
    `[SUMMARY] Cycle ${cycle} | ` +
    `Innings ${innings} | Source: ${result.source}`
  );

  return result;
}