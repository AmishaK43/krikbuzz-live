import {
  Sparkles,
  Zap,
  Clock,
  BarChart3
} from 'lucide-react';

import type {
  InningsSummary
} from '../types/match';

interface Props {
  summaries: InningsSummary[];
}

export default function InningsInsights({
  summaries
}: Props) {

  return (
    <section
      id="insights"
      className="rounded-2xl border border-white/10 bg-surface p-5"
    >
      <div className="mb-5 flex items-center gap-3">

        <div className="rounded-xl bg-accent/10 p-3">
          <Sparkles className="h-6 w-6 text-accent" />
        </div>

        <div>
          <h2 className="text-lg font-bold text-white">
            Innings Insights
          </h2>

          <p className="text-xs text-muted">
            Intelligent post-innings analysis
          </p>
        </div>

      </div>

      {summaries.length === 0 ? (

        <div className="rounded-xl border border-dashed border-white/10 p-6 text-center">

          <BarChart3 className="mx-auto mb-3 h-8 w-8 text-muted" />

          <p className="text-sm font-medium">
            Waiting for innings completion
          </p>

          <p className="mt-2 text-xs text-muted">
            Match insights will appear automatically
            when an innings ends.
          </p>

        </div>

      ) : (

        <div className="max-h-[600px] space-y-4 overflow-y-auto">

          {summaries.map(item => (

            <article
              key={item.id}
              className="rounded-xl border border-white/10 bg-background p-4"
            >

              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">

                <span className="text-xs font-bold uppercase tracking-wider text-muted">
                  Match #{item.cycle} · Innings {item.innings}
                </span>

                <span className={
                  item.source === 'ai'
                    ? 'rounded-full bg-accent/10 px-3 py-1 text-xs font-bold text-accent'
                    : 'rounded-full bg-white/5 px-3 py-1 text-xs text-muted'
                }>
                  {item.source === 'ai'
                    ? 'AI Generated'
                    : 'Stats Based'}
                </span>

              </div>

              <p className="text-sm leading-relaxed text-slate-200">
                {item.summary}
              </p>

              <div className="my-4 border-t border-white/10" />

              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-accent">
                Key Highlights
              </h3>

              <div className="space-y-3">

                {item.highlights.map((highlight, index) => (

                  <div
                    key={index}
                    className="flex items-start gap-3 rounded-lg bg-white/5 p-3"
                  >

                    <Zap className="mt-0.5 h-4 w-4 shrink-0 text-accent" />

                    <p className="text-sm text-slate-300">
                      {highlight}
                    </p>

                  </div>

                ))}

              </div>

              <div className="mt-4 flex items-center gap-2 text-xs text-muted">

                <Clock className="h-3 w-3" />

                {new Date(item.createdAt).toLocaleString()}

              </div>

            </article>

          ))}

        </div>

      )}

    </section>
  );
}