import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import prisma from '../config/db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

function isValidEndpoint(endpoint) {
  if (
    typeof endpoint !== 'string' ||
    endpoint.length > 1500
  ) {
    return false;
  }

  try {
    const url = new URL(endpoint);

    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      url.hash
    ) {
      return false;
    }

    return (
      (
        url.hostname === 'fcm.googleapis.com' &&
        url.pathname.startsWith('/fcm/send/')
      ) ||
      (
        url.hostname === 'updates.push.services.mozilla.com' &&
        url.pathname.startsWith('/wpush/')
      )
    );
  } catch {
    return false;
  }
}

function isValidKey(value, bytes) {
  return (
    typeof value === 'string' &&
    /^[A-Za-z0-9_-]+$/.test(value) &&
    value.length <= 100 &&
    Buffer.from(value, 'base64url').length === bytes
  );
}

// Return the public VAPID key.
router.get('/public-key', (req, res) => {
  const publicKey = process.env.VAPID_PUBLIC_KEY;

  if (
    !publicKey ||
    !process.env.VAPID_PRIVATE_KEY ||
    !process.env.VAPID_SUBJECT
  ) {
    return res.status(503).json({
      error: 'Push notifications are unavailable'
    });
  }

  res.json({ publicKey });
});

router.use(
  rateLimit({
    windowMs: 60000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false
  })
);

router.use(authenticate);
router.post('/status', async (req, res) => {
  const { endpoint } = req.body || {};

  if (!isValidEndpoint(endpoint)) {
    return res.status(400).json({
      error: 'Invalid endpoint'
    });
  }

  const subscription =
    await prisma.pushSubscription.findFirst({
      where: {
        endpoint,
        userId: req.user.id
      },

      select: {
        id: true
      }
    });

  res.json({
    subscribed: Boolean(subscription)
  });
});
// Register a device for wicket notifications.
router.post('/subscribe', async (req, res) => {
  const { endpoint, keys } = req.body || {};

  if (
    !isValidEndpoint(endpoint) ||
    !isValidKey(keys?.p256dh, 65) ||
    !isValidKey(keys?.auth, 16)
  ) {
    return res.status(400).json({
      error: 'Invalid push subscription'
    });
  }

  await prisma.pushSubscription.upsert({
    where: { endpoint },

    update: {
      userId: req.user.id,
      p256dh: keys.p256dh,
      auth: keys.auth
    },

    create: {
      userId: req.user.id,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth
    }
  });

  res.status(200).json({
    subscribed: true,
    message: 'Wicket notifications enabled'
  });
});

// Disable notifications for this device.
router.post('/unsubscribe', async (req, res) => {
  const { endpoint } = req.body || {};

  if (!isValidEndpoint(endpoint)) {
    return res.status(400).json({
      error: 'Invalid endpoint'
    });
  }

  await prisma.pushSubscription.deleteMany({
    where: {
      endpoint,
      userId: req.user.id
    }
  });

  res.json({
    subscribed: false,
    message: 'Wicket notifications disabled'
  });
});

export default router;