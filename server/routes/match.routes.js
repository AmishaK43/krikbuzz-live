import express from 'express';
import prisma from '../config/db.js';
import { askMatch } from '../ai/ask.js';
import rateLimit from 'express-rate-limit';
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

import { z } from 'zod';

import {
  submitPrediction,
  getLeaderboard
} from '../services/prediction.service.js';
import { moderateMessage } from '../ai/moderation.js';
import { chatRateLimit } from '../middleware/chatRateLimit.js';
import { matchEvents } from '../services/match.service.js';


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
const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(5),
  bucket: z.enum(['0-5', '6-10', '11+']),
  cycle: z.number().int().positive().optional()
});

router.post(
  '/:id/predictions',
  authenticate,
  async (req, res) => {

    const result = predictionSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        error: 'Invalid prediction',
        details: result.error.issues
      });
    }

    const prediction = await submitPrediction(
      req.params.id,
      req.user.id,
      result.data
    );

    res.status(201).json({ prediction });
  }
);

router.get('/:id/predictions', authenticate,
  async (req, res) => {

    const predictions = await prisma.prediction.findMany({
      where: {
        matchId: req.params.id,
        userId: req.user.id
      },
      orderBy: { createdAt: 'desc' },
      take: 50
    });

    res.json({ predictions });
  }
);

router.get('/:id/leaderboard', async (req, res) => {

  const match = await prisma.match.findUnique({
    where: { id: req.params.id }
  });

  if (!match) {
    return res.status(404).json({
      error: 'Match not found'
    });
  }

  const leaderboard = await getLeaderboard(req.params.id);

  res.json({ leaderboard });
});

router.post(
  '/:id/chat',
  authenticate,
  chatRateLimit,
  async (req, res) => {

    const result = z.object({
      text: z.string().trim().min(1).max(500)
    }).safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        error: 'Message must contain 1–500 characters'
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

    let moderation;

    try {
      moderation = await moderateMessage(
        result.data.text
      );
    } catch (error) {
      console.error('Moderation:', error.message);

      return res.status(503).json({
        error: 'Moderation temporarily unavailable'
      });
    }

    if (!moderation.allowed) {
      return res.status(422).json({
        error: 'Message blocked by moderation'
      });
    }

    const message = await prisma.chat.create({
      data: {
        matchId: match.id,
        userId: req.user.id,
        text: result.data.text
      },

      include: {
        user: {
          select: {
            id: true,
            name: true
          }
        }
      }
    });

    matchEvents.emit('chat', {
      type: 'chat',
      matchId: match.id,
      message
    });

    res.status(201).json({ message });
  }
);

router.get('/:id/chat', async (req, res) => {

  const messages = await prisma.chat.findMany({
    where: {
      matchId: req.params.id
    },

    include: {
      user: {
        select: {
          id: true,
          name: true
        }
      }
    },

    orderBy: {
      createdAt: 'desc'
    },

    take: 50
  });

  res.json({
    messages: messages.reverse()
  });
});
const askLimiter = rateLimit({
  windowMs: 60000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'Too many questions. Please try again later.'
  }
});

router.post('/:id/ask', askLimiter, async (req, res) => {

  const result = z.object({
    question: z.string().trim().min(1).max(300)
  }).safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: 'Question must contain 1–300 characters'
    });
  }

  const response = await askMatch(
    req.params.id,
    result.data.question
  );

  res.json(response);
});
router.get('/:id/recent', async (req, res) => {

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
      matchId: match.id,
      seq: { lte: match.seq }
    },
    orderBy: { seq: 'desc' },
    take: 40
  });

  res.json({
    match: formatMatch(match),
    balls: balls.reverse().map(formatBall)
  });
});
router.get('/:id/summaries', async (req, res) => {
  const matchId = req.params.id;

  const summaries = await prisma.inningsSummary.findMany({
    where: {
      matchId
    },
    orderBy: [
      { cycle: 'desc' },
      { innings: 'desc' }
    ],
    take: 6
  });

  res.json({
    summaries
  });
});
export default router;
