import 'dotenv/config';
import * as webpush from 'web-push';
import prisma from '../config/db.js';

const queue = [];

const MAX_PENDING = 20;
const BATCH_SIZE = 5;
const MAX_AGE_MS = 60000;

let processing = false;
let configured = false;

function configurePush() {
  if (configured) return true;

  const {
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY,
    VAPID_SUBJECT
  } = process.env;

  if (
    !VAPID_PUBLIC_KEY ||
    !VAPID_PRIVATE_KEY ||
    !VAPID_SUBJECT
  ) {
    return false;
  }

  webpush.setVapidDetails(
    VAPID_SUBJECT,
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );

  configured = true;

  return true;
}

async function sendNotification(subscription, payload) {
  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: {
          p256dh: subscription.p256dh,
          auth: subscription.auth
        }
      },
      payload,
      {
        TTL: 60,
        urgency: 'high',
        timeout: 5000
      }
    );

    return true;

  } catch (error) {
    // Remove expired browser subscriptions.
    if (
      error.statusCode === 404 ||
      error.statusCode === 410
    ) {
      await prisma.pushSubscription.deleteMany({
        where: {
          id: subscription.id,
          updatedAt: subscription.updatedAt
        }
      });
    } else {
      console.warn(
        '[PUSH] Delivery failed:',
        error.statusCode || error.name
      );
    }

    return false;
  }
}

async function notifyWicket(ball) {
  if (!configurePush()) return;

  const payload = JSON.stringify({
    title: 'Wicket! - Krikbuzz Live',

    body:
      `${ball.batter} is dismissed! ` +
      `Innings ${ball.innings}, Over ${ball.over}.`,

    tag: `wicket-${ball.seq}`,

    url: '/'
  });

  let delivered = 0;
  let attempted = 0;
  let lastId = null;

  while (true) {
    const subscriptions =
      await prisma.pushSubscription.findMany({
        where: lastId
          ? { id: { gt: lastId } }
          : {},

        orderBy: { id: 'asc' },

        take: BATCH_SIZE
      });

    if (!subscriptions.length) break;

    const results = await Promise.allSettled(
      subscriptions.map(subscription =>
        sendNotification(subscription, payload)
      )
    );

    attempted += subscriptions.length;

    delivered += results.filter(
      result =>
        result.status === 'fulfilled' &&
        result.value === true
    ).length;

    lastId =
      subscriptions[subscriptions.length - 1].id;
  }

  console.log(
    `[PUSH] Wicket #${ball.seq}: ` +
    `${delivered}/${attempted} accepted`
  );
}

async function processQueue() {
  if (processing) return;

  processing = true;

  try {
    while (queue.length > 0) {
      const { ball, queuedAt } = queue.shift();

      if (Date.now() - queuedAt > MAX_AGE_MS) {
        continue;
      }

      try {
        await notifyWicket(ball);
      } catch (error) {
        console.warn(
          '[PUSH] Notification processing failed:',
          error.name
        );
      }
    }
  } finally {
    processing = false;
  }
}

export function queueWicketNotification(ball) {
  if (!ball.wicket) return;

  if (queue.length >= MAX_PENDING) return;

  queue.push({
    ball,
    queuedAt: Date.now()
  });

  setImmediate(() => {
    void processQueue();
  });
}