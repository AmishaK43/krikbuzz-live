import { randomUUID } from 'node:crypto';
import redis from '../config/redis.js';

const WINDOW = 10000;
const LIMIT = 5;

const script = `
  local time = redis.call('TIME')

  local now =
    tonumber(time[1]) * 1000 +
    math.floor(tonumber(time[2]) / 1000)

  local window = tonumber(ARGV[1])
  local limit = tonumber(ARGV[2])

  redis.call(
    'ZREMRANGEBYSCORE',
    KEYS[1],
    '-inf',
    now - window
  )

  local count = redis.call('ZCARD', KEYS[1])

  if count >= limit then
    return 0
  end

  redis.call(
    'ZADD',
    KEYS[1],
    now,
    ARGV[3]
  )

  redis.call('PEXPIRE', KEYS[1], window)

  return 1
`;

export async function chatRateLimit(req, res, next) {
  const key = 'chat-rate:' + req.user.id;

  try {
    if (!redis.isReady) {
      throw new Error('Redis unavailable');
    }

    const allowed = await redis.eval(script, {
      keys: [key],
      arguments: [
        String(WINDOW),
        String(LIMIT),
        randomUUID()
      ]
    });

    if (Number(allowed) === 0) {
      return res.status(429).json({
        error: 'Maximum 5 messages per 10 seconds'
      });
    }

    next();

  } catch (error) {
    console.error('Rate limiter:', error.message);

    return res.status(503).json({
      error: 'Chat temporarily unavailable'
    });
  }
}