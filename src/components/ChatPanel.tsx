import { useState } from 'react';
import type { FormEvent } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import type { ChatMessage, Session } from '../types/match';

interface Props {
  chat: ChatMessage[];
  session: Session | null;
  live: boolean;
}

export default function ChatPanel({
  chat,
  session,
  live
}: Props) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function sendMessage(e: FormEvent) {
    e.preventDefault();

    if (!session || !text.trim() || sending || !live) {
      return;
    }

    setSending(true);
    setError('');

    try {
      const response = await fetch('/api/matches/demo/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`
        },
        body: JSON.stringify({
          text: text.trim()
        }),
        signal: AbortSignal.timeout(50000)
      });

      if (response.status === 422) {
        throw new Error(
          'Message blocked by moderation. Please keep the chat respectful.'
        );
      }

      if (response.status === 429) {
        throw new Error(
          'Too many messages. Please wait a few seconds.'
        );
      }

      if (response.status === 401) {
        throw new Error('Please log in again.');
      }

      if (response.status === 503) {
        throw new Error(
          'Chat moderation is temporarily unavailable. Try again shortly.'
        );
      }

      if (!response.ok) {
        throw new Error('Unable to send message.');
      }

      setText('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong.'
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-surface p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-bold">
          <MessageCircle size={18} className="text-accent" />
          Fan Chat
        </h2>

        <span className="text-xs text-muted">
          AI moderated
        </span>
      </div>

      <div
        className="h-72 space-y-3 overflow-y-auto pr-1"
        role="log"
        aria-label="Fan chat messages"
        aria-live="polite"
      >
        {chat.length === 0 && (
          <p className="py-8 text-center text-sm text-muted">
            No messages yet. Start the conversation!
          </p>
        )}

        {[...chat]
          .sort(
            (a, b) =>
              new Date(a.createdAt).getTime() -
              new Date(b.createdAt).getTime()
          )
          .map(message => (
            <div
              key={message.id}
              className="rounded-xl bg-background p-3"
            >
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-accent">
                  {message.user.name}
                  {message.user.id === session?.user.id && ' (You)'}
                </span>

                <time
                  dateTime={message.createdAt}
                  className="text-xs text-muted"
                >
                  {new Date(
                    message.createdAt
                  ).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </time>
              </div>

              <p className="break-words text-sm">
                {message.text}
              </p>
            </div>
          ))}
      </div>

      {error && (
        <p
          role="alert"
          className="mt-3 text-sm text-red-400"
        >
          {error}
        </p>
      )}

      {session ? (
        <form
          onSubmit={sendMessage}
          className="mt-4 flex gap-2"
        >
          <input
            type="text"
            aria-label="Chat message"
            placeholder="Share your thoughts..."
            value={text}
            maxLength={300}
            onChange={e => setText(e.target.value)}
            disabled={sending || !live}
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-background px-3 py-3 text-sm outline-none focus:border-accent"
          />

          <button
            type="submit"
            aria-label="Send message"
            disabled={!text.trim() || sending || !live}
            className="rounded-xl bg-accent px-4 text-black disabled:opacity-40"
          >
            {sending ? '...' : <Send size={18} />}
          </button>
        </form>
      ) : (
        <p className="mt-4 text-center text-sm text-muted">
          Log in to join the conversation.
        </p>
      )}

      {session && !live && (
        <p className="mt-2 text-xs text-muted">
          Chat will resume when the connection is restored.
        </p>
      )}

      <p className="mt-3 text-xs text-muted">
        Respect other fans. Maximum 5 messages per 10 seconds.
      </p>
    </section>
  );
}