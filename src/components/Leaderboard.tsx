import { Trophy } from 'lucide-react';

import type {
  LeaderboardEntry
} from '../types/match';

export default function Leaderboard({
  entries,
  userId
}: {
  entries: LeaderboardEntry[];
  userId?: string;
}) {

  return (
    <section className="rounded-3xl border
      border-slate-800 bg-surface p-5">

      <div className="mb-5 flex items-center gap-2">

        <Trophy size={20} className="text-amber-400" />

        <h2 className="text-lg font-bold">
          Fan leaderboard
        </h2>

      </div>

      {!entries.length && (

        <p className="rounded-xl bg-background
          p-5 text-center text-sm text-muted">

          No predictions yet.
          Be the first to score points!

        </p>

      )}

      <div className="space-y-2">

        {entries.slice(0, 10).map(entry => (

          <div
            key={entry.userId}
            className={
              'flex items-center gap-3 rounded-xl p-3 ' +
              (entry.userId === userId
                ? 'border border-accent/40 bg-accent/10'
                : 'bg-background')
            }>

            <div className={
              'flex h-9 w-9 shrink-0 items-center ' +
              'justify-center rounded-lg font-bold ' +
              (entry.rank === 1
                ? 'bg-amber-400/20 text-amber-400'
                : entry.rank === 2
                  ? 'bg-slate-600 text-slate-200'
                  : entry.rank === 3
                    ? 'bg-orange-500/20 text-orange-400'
                    : 'bg-panel text-muted')
            }>

              #{entry.rank}

            </div>

            <div className="min-w-0 flex-1">

              <p className="truncate text-sm font-bold">

                {entry.name}

                {entry.userId === userId && ' (You)'}

              </p>

              <p className="text-xs text-muted">
                {entry.predictions} predictions
              </p>

            </div>

            <div className="text-right">

              <p className="font-black text-accent">
                {entry.points}
              </p>

              <p className="text-xs text-muted">
                pts
              </p>

            </div>

          </div>

        ))}

      </div>

    </section>
  );
}