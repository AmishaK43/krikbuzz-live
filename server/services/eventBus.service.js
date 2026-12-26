import { randomUUID } from 'node:crypto';
import redis from '../config/redis.js';

const INSTANCE_ID = randomUUID();
const CHANNEL = 'krikbuzz:match-events';

const EVENT_TYPES = new Set([
  'ball',
  'chat',
  'leaderboard',
  'commentary',
  'summary'
]);

let subscriber = null;
let active = false;

export async function initializeEventBus(onEvent) {
  if (active) return;

  subscriber = redis.duplicate();

  subscriber.on('error', error => {
    console.error(
      '[PUBSUB] Subscriber error:',
      error.message
    );
  });

  try {
    await subscriber.connect();

    await subscriber.subscribe(CHANNEL, message => {
      try {
        const envelope = JSON.parse(message);

        // Local events are already broadcast locally.
        if (envelope.origin === INSTANCE_ID) {
          return;
        }

        const event = envelope.event;

        if (
          !event ||
          event.matchId !== 'demo' ||
          !EVENT_TYPES.has(event.type)
        ) {
          return;
        }

        onEvent(event);

      } catch (error) {
        console.error(
          '[PUBSUB] Invalid event:',
          error.message
        );
      }
    });

    active = true;

    console.log(
      `[PUBSUB] Subscribed to ${CHANNEL}`
    );

    console.log(
      `[PUBSUB] Instance: ${INSTANCE_ID}`
    );

  } catch (error) {
    if (subscriber?.isOpen) {
      await subscriber.destroy();
    }

    subscriber = null;
    throw error;
  }
}

export async function publishMatchEvent(event) {
  if (
    !active ||
    !redis.isReady ||
    !event ||
    !EVENT_TYPES.has(event.type)
  ) {
    return;
  }

  try {
    await redis.publish(
      CHANNEL,
      JSON.stringify({
        origin: INSTANCE_ID,
        event
      })
    );

  } catch (error) {
    console.error(
      '[PUBSUB] Publish failed:',
      error.message
    );
  }
}

export async function stopEventBus() {
  active = false;

  if (!subscriber) return;

  try {
    if (subscriber.isReady) {
      await subscriber.unsubscribe(CHANNEL);
      await subscriber.quit();
    } else if (subscriber.isOpen) {
      subscriber.destroy();
    }
  } finally {
    subscriber = null;
  }

  console.log('[PUBSUB] Event bus stopped');
}