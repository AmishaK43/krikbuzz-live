import { useEffect, useState } from 'react';
import { Target, Lock } from 'lucide-react';

import { api } from '../services/api';

import type {
  Match,
  Session
} from '../types/match';

interface Prediction {
  id: string;
  cycle: number;
  innings: number;
  over: number;
  bucket: string;
  actual: string | null;
  points: number | null;
}

interface Props {
  match: Match;
  session: Session | null;
  live: boolean;
}

const BUCKETS = ['0-5', '6-10', '11+'];

export default function PredictionPanel({
  match,
  session,
  live
}: Props) {

  const target = match.predictionTarget;

  const [bucket, setBucket] = useState('6-10');
  const [history, setHistory] = useState<Prediction[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const token = session?.token;

  const targetKey =
    `${target.cycle}-${target.innings}-${target.over}`;

  const settlementKey =
    `${match.scoreboard.cycle}-` +
    `${match.scoreboard.innings}-` +
    `${Math.floor(match.scoreboard.legalBalls / 6)}-` +
    `${match.scoreboard.phase}`;

  useEffect(() => {

    if (!token) {
      setHistory([]);
      return;
    }

    let active = true;

    api<{ predictions: Prediction[] }>(
      '/matches/demo/predictions',
      {},
      token
    )
      .then(result => {
        if (active) setHistory(result.predictions);
      })
      .catch(err => {
        if (active) setError(err.message);
      });

    return () => {
      active = false;
    };

  }, [token, targetKey, settlementKey]);

  useEffect(() => {
    setError('');
  }, [targetKey]);

  const existing = history.find(item =>
    item.cycle === target.cycle &&
    item.innings === target.innings &&
    item.over === target.over
  );

  async function submit() {

    if (!token || existing || !live) return;

    setBusy(true);
    setError('');

    try {

      const result = await api<{
        prediction: Prediction;
      }>(
        '/matches/demo/predictions',
        {
          method: 'POST',
          body: JSON.stringify({
            ...target,
            bucket
          })
        },
        token
      );

      setHistory(previous => [
        result.prediction,
        ...previous.filter(item =>
          item.id !== result.prediction.id
        )
      ]);

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : 'Prediction unavailable'
      );

    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border
      border-slate-800 bg-surface p-5">

      <div className="flex items-center gap-2">

        <Target size={20} className="text-accent" />

        <h2 className="text-lg font-bold">
          Predict the next over
        </h2>

      </div>

      <div className="my-4 flex flex-wrap
        items-center justify-between gap-2">

        <p className="text-sm text-muted">
          Innings {target.innings} · Over {target.over}
        </p>

        <span className="rounded-full bg-accent/10
          px-3 py-1 text-xs font-bold text-accent">

          {existing ? 'SUBMITTED' : live ? 'OPEN' : 'OFFLINE'}

        </span>

      </div>

      <div className="grid grid-cols-3 gap-2">

        {BUCKETS.map(item => (

          <button
            key={item}
            disabled={!!existing || busy || !live}
            aria-pressed={
              (existing?.bucket || bucket) === item
            }
            onClick={() => setBucket(item)}
            className={
              'rounded-xl border p-4 text-center transition ' +
              ((existing?.bucket || bucket) === item
                ? 'border-accent bg-accent/10 text-accent'
                : 'border-slate-700 bg-background')
            }>

            <span className="block text-xl font-black">
              {item}
            </span>

            <span className="text-xs text-muted">
              runs
            </span>

          </button>

        ))}

      </div>

      {session ? (

        <button
          onClick={submit}
          disabled={!!existing || busy || !live}
          className="mt-4 flex w-full items-center
            justify-center gap-2 rounded-xl bg-accent
            py-3 font-bold text-background">

          <Lock size={16} />

          {existing
            ? 'Prediction locked'
            : busy
              ? 'Submitting...'
              : 'Lock prediction'}

        </button>

      ) : (

        <p className="mt-4 rounded-xl bg-background
          p-3 text-center text-sm text-muted">

          Sign in to submit your prediction.

        </p>

      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-400">
          {error}
        </p>
      )}

      <p className="mt-3 text-xs text-muted">

        Correct bucket: +10 points · Adjacent bucket: +3 points

      </p>

      {history.length > 0 && (

        <div className="mt-5 border-t
          border-slate-800 pt-4">

          <h3 className="mb-3 text-sm font-semibold">
            Your recent predictions
          </h3>

          {history.slice(0, 3).map(item => (

            <div
              key={item.id}
              className="flex items-center justify-between
                gap-2 border-b border-slate-800
                py-3 text-sm">

              <div>

                <p>
                  Innings {item.innings} · Over {item.over}
                </p>

                <p className="text-xs text-muted">

                  Predicted {item.bucket}
                  {item.actual && ` · Actual ${item.actual}`}

                </p>

              </div>

              <span className="font-bold text-accent">

                {item.points === null
                  ? 'Pending'
                  : `+${item.points}`}

              </span>

            </div>

          ))}

        </div>

      )}

    </section>
  );
}