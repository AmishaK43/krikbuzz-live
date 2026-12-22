import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import prisma from '../config/db.js';
import { generateToken } from '../utils/jwt.js';

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'Too many attempts. Try again later.'
  }
});

router.use(authLimiter);

const passwordSchema = z.string()
  .min(8, 'Password must contain at least 8 characters')
  .refine(
    password => Buffer.byteLength(password) <= 72,
    'Password is too long'
  );

const loginSchema = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  password: passwordSchema
});

const signupSchema = loginSchema.extend({
  name: z.string().trim().min(1).max(50)
});

const publicUser = {
  id: true,
  email: true,
  name: true,
  role: true
};

const dummyHash = await bcrypt.hash(
  'not-a-real-password',
  12
);

// SIGNUP
router.post('/signup', async (req, res) => {
  const result = signupSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: 'Invalid signup details',
      details: result.error.issues
    });
  }

  const { name, email, password } = result.data;

  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: 'fan'
      },
      select: publicUser
    });

    return res.status(201).json({
      token: generateToken(user),
      user
    });

  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({
        error: 'Email already registered'
      });
    }

    throw error;
  }
});

// LOGIN
router.post('/login', async (req, res) => {
  const result = loginSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: 'Invalid login details'
    });
  }

  const { email, password } = result.data;

  const user = await prisma.user.findUnique({
    where: { email }
  });

  const isValid = await bcrypt.compare(
    password,
    user?.passwordHash || dummyHash
  );

  if (!user || !isValid) {
    return res.status(401).json({
      error: 'Invalid email or password'
    });
  }

  return res.status(200).json({
    token: generateToken(user),
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    }
  });
});

export default router;