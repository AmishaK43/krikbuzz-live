import 'dotenv/config';
import { createClient } from 'redis';

const redis = createClient({
  url: process.env.REDIS_URL,

  socket: {
    connectTimeout: 3000
  }
});

redis.on('error', error => {
  console.error('Redis error:', error.message);
});

export async function connectRedis() {
  if (!redis.isOpen) {
    await redis.connect();
  }

  console.log('Redis connected successfully');
}

export async function disconnectRedis() {
  if (redis.isOpen) {
    await redis.quit();
  }
}

export default redis;