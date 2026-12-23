import { Activity, Target, Zap } from 'lucide-react';

import type { Match } from '../types/match';

export function outcomeColor(outcome: string) {

  if (outcome === 'W') {
    return 'bg-red-500/20 text-red-400';
  }

  if (outcome === '4' || outcome === '6') {
    return 'bg-accent text-background';
  }

  if (outcome === 'WD' || outcome === 'NB') {
    return 'bg-amber-500/20 text-amber-400';
  }

  return 'bg-slate-800 text-slate-300';
}

export default function Scoreboard({
  match
}: {
  match: Match;
}) {

  const board = match.scoreboard;

  const progress = Math.min(
    100,
    board.legalBalls / (match.maxOvers * 6) * 100
  );

  return (
    <section
      id="scorecard"
      className="overflow-hidden rounded-3xl
        border border-slate-700/60 bg-surface">

      <div className="relative bg-gradient-to-br
        from-slate-800 to-surface p-5 sm:p-8">

        <div className="mb-6 flex flex-wrap
          items-center justify-between gap-3">

          <span className="text-sm font-medium text-muted">
            {match.format} · Innings {board.innings}
          </span>

          <span className="rounded-full bg-accent/10
            px-3 py-1 text-xs font-semibold text-accent">

            LIVE SIMULATION
          </span>

        </div>

        <div className="grid grid-cols-2 gap-4">

          {match.teams.map(team => {

            const current = team.short === board.team;

            const inningsScore = current
              ? board
              : board.innings === 2
                ? board.first
                : null;

            return (
              <div key={team.short}
                className="min-w-0">

                <div className="mb-4 flex items-center gap-3">

                  <div
                    style={{
                      color: team.color,
                      backgroundColor: team.color + '20'
                    }}
                    className="flex h-12 w-12 shrink-0
                      items-center justify-center
                      rounded-xl text-sm font-black">

                    {team.short}

                  </div>

                  <span className="text-sm font-semibold">
                    {team.name}
                  </span>

                </div>

                <p className={
                  current
                    ? 'text-4xl font-black text-white sm:text-6xl'
                    : 'text-3xl font-bold text-muted sm:text-5xl'
                }>

                  {inningsScore
                    ? `${inningsScore.runs}/${inningsScore.wickets}`
                    : 'Yet to bat'}

                </p>

                {current && (
                  <p className="mt-2 text-sm text-muted">
                    {board.overs} / {match.maxOvers} overs
                  </p>
                )}

              </div>
            );
          })}

        </div>

        <div className="mt-7 h-2 overflow-hidden
          rounded-full bg-slate-700">

          <div
            style={{ width: `${progress}%` }}
            className="h-full rounded-full bg-accent
              transition-all duration-500"
          />

        </div>

        {board.target !== null && (
          <p className="mt-4 text-sm text-accent">

            Target: {board.target} ·{' '}
            {Math.max(0, board.target - board.runs)}
            {' '}runs needed

          </p>
        )}

      </div>

      <div className="grid grid-cols-3 divide-x
        divide-slate-800 border-t border-slate-800">

        {[
          {
            icon: Activity,
            label: 'Run rate',
            value: board.runRate.toFixed(2)
          },
          {
            icon: Target,
            label: 'Extras',
            value: board.extras
          },
          {
            icon: Zap,
            label: 'Ball sequence',
            value: match.seq
          }
        ].map(item => (

          <div key={item.label} className="p-4 sm:p-5">

            <item.icon
              size={17}
              className="mb-2 text-accent"
            />

            <p className="text-xl font-bold">
              {item.value}
            </p>

            <p className="mt-1 text-xs text-muted">
              {item.label}
            </p>

          </div>
        ))}

      </div>

      <div className="border-t border-slate-800 p-5">

        <h3 className="mb-3 text-sm font-semibold text-muted">
          Recent deliveries
        </h3>

        <div className="flex flex-wrap gap-2">

          {board.recent.map(ball => (

            <span
              key={ball.seq}
              aria-label={`Delivery ${ball.seq}: ${ball.outcome}`}
              className={
                'flex h-9 w-9 items-center justify-center ' +
                'rounded-full text-xs font-bold ' +
                outcomeColor(ball.outcome)
              }>

              {ball.outcome}

            </span>

          ))}

        </div>

      </div>

    </section>
  );
}