import { Radio, Sparkles } from 'lucide-react';
import type { Ball } from '../types/match';

import { outcomeColor } from './Scoreboard';

export default function Commentary({
  balls
}: {
  balls: Ball[];
}) {

  return (
    <section
      id="commentary"
      className="rounded-3xl border
        border-slate-800 bg-surface p-5">

      <div className="mb-5 flex items-center gap-2">

        <Radio size={20} className="text-accent" />

        <h2 className="text-lg font-bold">
          Ball-by-ball
        </h2>

      </div>

      {!balls.length && (
        <p className="py-6 text-center text-muted">
          Waiting for deliveries...
        </p>
      )}

      <div className="max-h-[500px] space-y-3
        overflow-y-auto pr-2">

        {[...balls].reverse().map(ball => (

          <article
            key={ball.seq}
            className="flex gap-3 rounded-xl
              border border-slate-800 bg-background p-4">

            <span className={
              'flex h-10 w-10 shrink-0 items-center ' +
              'justify-center rounded-full font-bold ' +
              outcomeColor(ball.outcome)
            }>

              {ball.outcome}

            </span>

            <div className="min-w-0 flex-1">

              <div className="mb-1 flex flex-wrap
                items-center gap-2 text-xs text-muted">

                <span>
                  {ball.over - 1}.{ball.ballInOver}
                  {' '}· #{ball.seq}
                </span>

                {ball.commentarySource === 'ai' && (

                  <span className="flex items-center gap-1
                    text-violet-400">

                    <Sparkles size={12} />
                    AI

                  </span>

                )}

              </div>

              <p className="text-sm leading-relaxed">
                {ball.commentary}
              </p>

            </div>

          </article>

        ))}

      </div>

    </section>
  );
}