import { useState } from 'react';
import type { FormEvent } from 'react';
import { Sparkles, Send, Database } from 'lucide-react';
import type { Session } from '../types/match';
import VoiceInput from './VoiceInput';
interface AskResponse {
  answer: string;
  source?: string;
  asOfSeq?: number;
  intentSource?: string;
}

interface Props {
  session: Session | null;
}

const suggestedQuestions = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'What is the current score?',
  'What happened on the last ball?'
];

export default function AskPanel({ session }: Props) {
  const [question, setQuestion] = useState('');
  const [askedQuestion, setAskedQuestion] = useState('');
  const [result, setResult] = useState<AskResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function ask(value: string) {
    const cleanQuestion = value.trim();

    if (!cleanQuestion || loading) return;

    setLoading(true);
    setError('');
    setResult(null);
    setAskedQuestion(cleanQuestion);
    setQuestion(cleanQuestion);

    try {
      const response = await fetch('/api/matches/demo/ask', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session
            ? { Authorization: `Bearer ${session.token}` }
            : {})
        },
        body: JSON.stringify({
          question: cleanQuestion
        }),
        signal: AbortSignal.timeout(50000)
      });

      if (response.status === 429) {
        throw new Error(
          'Too many questions. Please try again shortly.'
        );
      }

      if (response.status === 401) {
        throw new Error('Please log in to ask a question.');
      }

      if (!response.ok) {
        throw new Error('Unable to answer right now.');
      }

      const data: AskResponse = await response.json();

      setResult(data);
      setQuestion('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong.'
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void ask(question);
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-surface p-5">
      <div className="mb-4 flex items-center gap-3">
        <div className="rounded-xl bg-accent/10 p-3">
          <Sparkles size={22} className="text-accent" />
        </div>

        <div>
          <h2 className="font-bold">Ask the Match</h2>
          <p className="text-xs text-muted">
            Your intelligent cricket companion
          </p>
        </div>
      </div>

      <p className="mb-4 text-sm text-muted">
        Ask questions about the live match, players,
        scores and performance.
      </p>

      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {suggestedQuestions.map(item => (
          <button
            key={item}
            type="button"
            disabled={loading}
            onClick={() => void ask(item)}
            className="rounded-xl border border-white/10 bg-background p-3 text-left text-xs transition hover:border-accent hover:text-accent disabled:opacity-50"
          >
            {item}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          aria-label="Ask a match question"
          value={question}
          onChange={e => setQuestion(e.target.value)}
          placeholder="Ask anything about this match..."
          maxLength={300}
          disabled={loading}
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-background px-3 py-3 text-sm outline-none focus:border-accent"
        />

        <button
          type="submit"
          aria-label="Ask question"
          disabled={loading || !question.trim()}
          className="rounded-xl bg-accent px-4 text-black disabled:opacity-40"
        >
          <Send size={18} />
        </button>
      </form>
      <VoiceInput
        onTranscript={text =>
          setQuestion(text.slice(0, 300))
        }
        disabled={loading}
      />
      <div aria-live="polite">
        {loading && (
          <div role="status" className="mt-4 animate-pulse rounded-xl bg-background p-4 text-sm text-muted">
            Analyzing match data...
          </div>
        )}

        {result && (
          <div className="mt-4 rounded-xl border border-accent/20 bg-background p-4">
            <p className="mb-2 text-xs text-muted">
              {askedQuestion}
            </p>

            <p className="text-sm leading-relaxed">
              {result.answer}
            </p>

            {result.source === 'stored-match-data' && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-xs text-accent">
                <Database size={13} />

                <span>Grounded in stored match data</span>

                {result.asOfSeq !== undefined && (
                  <span className="text-muted">
                    • Ball #{result.asOfSeq}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-400">
          {error}
        </p>
      )}
    </section>
  );
}