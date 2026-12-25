import { Bell, BellOff, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Session } from '../types/match';

function decodePublicKey(value: string) {
  const padding = '='.repeat(
    (4 - value.length % 4) % 4
  );

  const base64 = (value + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const raw = window.atob(base64);

  const bytes = new Uint8Array(
    new ArrayBuffer(raw.length)
  );

  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }

  return bytes;
}

async function requestPush(
  path: string,
  token?: string,
  body?: unknown
) {
  const response = await fetch(
    `/api/push/${path}`,
    {
      method: body === undefined ? 'GET' : 'POST',

      headers: {
        'Content-Type': 'application/json',

        ...(token
          ? { Authorization: `Bearer ${token}` }
          : {})
      },

      body: body === undefined
        ? undefined
        : JSON.stringify(body),

      signal: AbortSignal.timeout(15000)
    }
  );

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.error || 'Notification request failed'
    );
  }

  return result;
}

export default function PushToggle({
  session,
  live
}: {
  session: Session | null;
  live: boolean;
}) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const supported =
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  const token = session?.token;

  useEffect(() => {
    let active = true;

    setEnabled(false);

    async function checkSubscription() {
      if (!supported || !token || !live) return;

      try {
        const registration =
          await navigator.serviceWorker.getRegistration();

        const subscription =
          await registration?.pushManager.getSubscription();

        if (!subscription) return;

        const result = await requestPush(
          'status',
          token,
          { endpoint: subscription.endpoint }
        );

        if (active) {
          setEnabled(result.subscribed);
        }

      } catch {
        // Allow the user to retry using the button.
      }
    }

    void checkSubscription();

    return () => {
      active = false;
    };

  }, [supported, token, live]);

  async function toggleNotifications() {
    if (!token || !live || busy || !supported) return;

    setBusy(true);
    setMessage('');

    let newSubscription: PushSubscription | null = null;

    try {
      if (!enabled) {
        const permission =
          await Notification.requestPermission();

        if (permission !== 'granted') {
          throw new Error(
            'Please allow notifications in browser settings.'
          );
        }
      }

      const registration =
        await navigator.serviceWorker.getRegistration();

      if (!registration?.active) {
        throw new Error(
          'Please refresh the application and try again.'
        );
      }

      let subscription =
        await registration.pushManager.getSubscription();

      if (enabled) {
        if (subscription) {
          await requestPush(
            'unsubscribe',
            token,
            { endpoint: subscription.endpoint }
          );

          setEnabled(false);

          await subscription.unsubscribe();
        }

        setEnabled(false);
        setMessage('Wicket notifications disabled.');

      } else {
        const { publicKey } =
          await requestPush('public-key');

        if (!subscription) {
          subscription =
            await registration.pushManager.subscribe({
              userVisibleOnly: true,

              applicationServerKey:
                decodePublicKey(publicKey)
            });

          newSubscription = subscription;
        }

        await requestPush(
          'subscribe',
          token,
          subscription.toJSON()
        );

        newSubscription = null;

        setEnabled(true);

        setMessage(
          'You will receive alerts when wickets fall.'
        );
      }

    } catch (error) {
      if (newSubscription) {
        await newSubscription
          .unsubscribe()
          .catch(() => {});
      }

      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to update notifications'
      );

    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border
      border-slate-800 bg-surface p-5">

      <div className="flex items-center gap-3">

        <div className="rounded-xl bg-accent/10
          p-3 text-accent">

          {enabled
            ? <Bell size={22} />
            : <BellOff size={22} />}
        </div>

        <div>
          <h2 className="font-bold">
            Wicket alerts
          </h2>

          <p className="text-sm text-muted">
            Get notified even when the tab is closed.
          </p>
        </div>

      </div>

      <button
        type="button"
        onClick={toggleNotifications}
        disabled={
          !session ||
          !live ||
          !supported ||
          busy
        }
        className="mt-4 flex w-full items-center
          justify-center gap-2 rounded-xl
          bg-accent px-4 py-3 font-semibold
          text-background
          disabled:cursor-not-allowed
          disabled:opacity-40"
      >
        {busy ? (
          <LoaderCircle
            size={18}
            className="animate-spin"
          />
        ) : enabled ? (
          <BellOff size={18} />
        ) : (
          <Bell size={18} />
        )}

        {busy
          ? 'Please wait...'
          : enabled
            ? 'Disable wicket alerts'
            : 'Enable wicket alerts'}
      </button>

      {!session && (
        <p className="mt-3 text-xs text-muted">
          Sign in to enable notifications.
        </p>
      )}

      {!supported && (
        <p className="mt-3 text-xs text-amber-400">
          Push notifications are unavailable
          in this browser.
        </p>
      )}

      {message && (
        <p
          role="status"
          className="mt-3 text-sm text-muted"
        >
          {message}
        </p>
      )}

    </section>
  );
}