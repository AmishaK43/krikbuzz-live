import {
  Activity,
  Target,
  Zap,
  Radio
} from 'lucide-react';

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

function deliveryLabel(outcome: string) {
  switch (outcome) {
    case 'W':
      return 'WICKET!';
    case '4':
      return 'FOUR!';
    case '6':
      return 'SIX!';
    case 'WD':
      return 'WIDE BALL';
    case 'NB':
      return 'NO BALL';
    case '0':
      return 'DOT BALL';
    case '1':
      return '1 RUN';
    default:
      return `${outcome} RUNS`;
  }
}

export default function Scoreboard({
  match
}: {
  match: Match;
}) {
  const board = match.scoreboard;

  const totalLegalBalls = match.maxOvers * 6;

  const remainingBalls = Math.max(
    0,
    totalLegalBalls - board.legalBalls
  );

  const progress = totalLegalBalls > 0
    ? Math.min(
        100,
        board.legalBalls / totalLegalBalls * 100
      )
    : 0;

  const runsNeeded = board.target !== null
    ? Math.max(0, board.target - board.runs)
    : null;

  const latestBall = [...board.recent]
    .sort((a, b) => b.seq - a.seq)[0];

  const isBoundary =
    latestBall?.outcome === '4' ||
    latestBall?.outcome === '6';

  const isWicket = latestBall?.outcome === 'W';

  return (
    <section
      id="scorecard"
      aria-label="Live match scoreboard"
      className="overflow-hidden rounded-3xl border border-white/10 bg-surface shadow-2xl shadow-black/20"
    >

      {/* Main scoreboard */}
      <div
        className="relative p-4 sm:p-8"
        style={{
          background:
            'radial-gradient(ellipse at top left, rgba(196,248,42,0.06), transparent 55%), linear-gradient(135deg, #1b2635, #101822)'
        }}
      >

        {/* Match status */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2">

          <span className="text-xs font-medium text-muted sm:text-sm">
            {match.format} · Innings {board.innings}
          </span>

          <span className="flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
            <Radio size={13} />
            SIMULATED
          </span>

        </div>

        {/* Latest delivery highlight */}
        <div className="mb-5 flex min-h-[42px] items-center justify-center">

          {latestBall && latestBall.seq === match.seq ? (
            <div
              key={latestBall.seq}
              className={`score-flash flex w-full items-center justify-between gap-2 rounded-xl border px-4 py-3 ${
                isWicket
                  ? 'border-red-500/30 bg-red-500/10 text-red-400'
                  : isBoundary
                    ? 'border-accent/30 bg-accent/10 text-accent'
                    : 'border-white/10 bg-background/50 text-slate-300'
              }`}
            >

              <div className="flex items-center gap-2">
                <Zap size={16} />

                <span className="text-xs font-black tracking-wider sm:text-sm">
                  {deliveryLabel(latestBall.outcome)}
                </span>
              </div>

              <span className="text-xs opacity-70">
                Ball #{latestBall.seq}
              </span>

            </div>
          ) : (
            <div className="w-full rounded-xl border border-white/10 bg-background/50 p-3 text-center text-xs text-muted">
              Waiting for the next delivery
            </div>
          )}

        </div>

        {/* Team scores */}
        <div className="grid grid-cols-2 gap-3 sm:gap-5">

          {match.teams.map(team => {

            const current = team.short === board.team;

            const inningsScore = current
              ? board
              : board.innings === 2
                ? board.first
                : null;

            const scoreText = inningsScore
              ? `${inningsScore.runs}/${inningsScore.wickets}`
              : 'Yet to bat';

            return (
              <div
                key={team.short}
                className={`min-w-0 rounded-2xl border p-3 sm:p-5 ${
                  current
                    ? 'border-white/15 bg-white/5'
                    : 'border-white/5 bg-background/30'
                }`}
              >

                <div className="mb-4 flex flex-col items-start gap-2 sm:flex-row sm:items-center">

                  <div
                    style={{
                      color: team.color,
                      backgroundColor: team.color + '20'
                    }}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-black sm:h-12 sm:w-12 sm:text-sm"
                  >
                    {team.short}
                  </div>

                  <span className="break-words text-xs font-semibold sm:text-sm">
                    {team.name}
                  </span>

                </div>

                {current && (
                  <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-accent">
                    <span className="h-2 w-2 rounded-full bg-accent" />
                    Batting
                  </div>
                )}

                <p
                  key={`${team.short}-${board.innings}-${scoreText}`}
                  className={`tabular-nums tracking-tight ${
                    current
                      ? 'score-flash text-3xl font-black text-white sm:text-5xl xl:text-6xl'
                      : inningsScore
                        ? 'text-3xl font-bold text-muted sm:text-5xl'
                        : 'text-xl font-bold text-muted sm:text-3xl'
                  }`}
                >
                  {scoreText}
                </p>

                {current && (
                  <p className="mt-2 text-xs text-muted sm:text-sm">
                    {board.overs} / {match.maxOvers} overs
                  </p>
                )}

              </div>
            );
          })}

        </div>

        {/* Innings progress */}
        <div className="mt-6">

          <div className="mb-2 flex items-center justify-between text-xs text-muted">
            <span>Innings progress</span>
            <span>
              {board.legalBalls}/{totalLegalBalls} legal balls
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Innings progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            className="h-2 overflow-hidden rounded-full bg-slate-700"
          >
            <div
              style={{ width: `${progress}%` }}
              className="h-full rounded-full bg-accent transition-all duration-300 motion-reduce:transition-none"
            />
          </div>

        </div>

        {/* Run chase */}
        {runsNeeded !== null && (
          <div className="mt-5 flex items-center gap-3 rounded-xl border border-accent/10 bg-accent/5 p-3 sm:p-4">

            <Target
              size={23}
              className="shrink-0 text-accent"
            />

            <div>
              <p className="text-sm font-semibold text-accent">
                {runsNeeded === 0
                  ? 'Target reached!'
                  : `${runsNeeded} runs needed`}
              </p>

              <p className="mt-1 text-xs text-muted">
                Target: {board.target} · {remainingBalls} legal balls remaining
              </p>
            </div>

          </div>
        )}

      </div>

      {/* Match statistics */}
      <div className="grid grid-cols-3 divide-x divide-white/5 border-t border-white/10">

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

          <div
            key={item.label}
            className="min-w-0 p-3 sm:p-5"
          >

            <item.icon
              size={17}
              className="mb-2 text-accent"
            />

            <p className="break-words text-lg font-black tabular-nums sm:text-2xl">
              {item.value}
            </p>

            <p className="mt-1 text-[10px] text-muted sm:text-xs">
              {item.label}
            </p>

          </div>
        ))}

      </div>

      {/* Recent deliveries */}
      <div className="border-t border-white/10 p-4 sm:p-5">

        <h3 className="mb-4 text-sm font-semibold text-muted">
          Recent deliveries
        </h3>

        {board.recent.length === 0 ? (
          <p className="text-xs text-muted">
            No deliveries yet.
          </p>
        ) : (

          <div className="flex flex-wrap gap-2">

            {board.recent.map(ball => (

              <span
                key={ball.seq}
                aria-label={`Delivery ${ball.seq}: ${deliveryLabel(ball.outcome)}`}
                className={
                  'flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold sm:h-9 sm:w-9 ' +
                  outcomeColor(ball.outcome) +
                  (ball.seq === match.seq
                    ? ' ring-2 ring-white/70 ring-offset-2 ring-offset-surface'
                    : '')
                }
              >
                {ball.outcome}
              </span>

            ))}

          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-4 text-[10px] text-muted">

          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-accent" />
            Boundary
          </span>

          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-400" />
            Wicket
          </span>

          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Wide / No-ball
          </span>

        </div>

      </div>

    </section>
  );
}