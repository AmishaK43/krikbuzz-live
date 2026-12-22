import express from 'express';
import prisma from '../config/db.js';

import {
  formatMatch,
  formatBall,
  simulateBall
} from '../services/match.service.js';

import {
  authenticate,
  requireAdmin
} from '../middleware/auth.js';

import { OUTCOMES } from '../engine/cricket.js';

const router = express.Router();

// GET all matches
router.get('/', async (req, res) => {
  const matches = await prisma.match.findMany();

  res.json({
    matches: matches.map(formatMatch)
  });
});

// GET a specific match
router.get('/:id', async (req, res) => {
  const match = await prisma.match.findUnique({
    where: { id: req.params.id }
  });

  if (!match) {
    return res.status(404).json({
      error: 'Match not found'
    });
  }

  res.json(formatMatch(match));
});

// GET missed balls
router.get('/:id/balls', async (req, res) => {
  const rawSince = req.query.since ?? '0';

  if (
    typeof rawSince !== 'string' ||
    !/^[0-9]+$/.test(rawSince)
  ) {
    return res.status(400).json({
      error: 'Invalid sequence number'
    });
  }

  const since = Number(rawSince);

  if (
    !Number.isSafeInteger(since) ||
    since > 2147483647
  ) {
    return res.status(400).json({
      error: 'Invalid sequence number'
    });
  }

  const match = await prisma.match.findUnique({
    where: { id: req.params.id }
  });

  if (!match) {
    return res.status(404).json({
      error: 'Match not found'
    });
  }

  const balls = await prisma.ball.findMany({
    where: {
      matchId: req.params.id,
      seq: { gt: since }
    },
    orderBy: { seq: 'asc' }
  });

  res.json({
    balls: balls.map(formatBall)
  });
});

// POST simulate delivery — admin only
router.post(
  '/:id/simulate',
  authenticate,
  requireAdmin,
  async (req, res) => {
    const outcome = req.body?.outcome;

    if (
      outcome !== undefined &&
      !OUTCOMES.includes(outcome)
    ) {
      return res.status(400).json({
        error: 'Invalid ball outcome'
      });
    }

    const ball = await simulateBall(
      req.params.id,
      outcome
    );

    res.json({ ball });
  }
);

export default router;
