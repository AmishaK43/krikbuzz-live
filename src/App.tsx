import {
  Activity,
  Wifi,
  WifiOff,
  LoaderCircle
} from 'lucide-react';
import { useState } from 'react';
import AuthPanel from './components/AuthPanel';
import type { Session } from './types/match';
import { useLiveMatch } from './hooks/useLiveMatch';
import Leaderboard from './components/Leaderboard';
import Scoreboard from './components/Scoreboard';
import Commentary from './components/Commentary';
import PredictionPanel from './components/PredictionPanel';
import ChatPanel from './components/ChatPanel';
import AskPanel from './components/AskPanel';
export default function App() {
  const [session, setSession] = useState<Session | null>(() => {

    try {

      const saved = sessionStorage.getItem('krikbuzz-session');

      return saved ? JSON.parse(saved) : null;

    } catch {
      return null;
    }
  });

  function updateSession(value: Session | null) {

    setSession(value);

    if (value) {
      sessionStorage.setItem(
        'krikbuzz-session',
        JSON.stringify(value)
      );
    } else {
      sessionStorage.removeItem('krikbuzz-session');
    }
  }
  const {
    match,
    balls,
    leaderboard,
    chat,
    status,
    error
  } = useLiveMatch();

  return (
    <div className="min-h-screen bg-background">

      <header className="sticky top-0 z-20
        border-b border-slate-800 bg-background/95
        backdrop-blur-xl">

        <div className="mx-auto flex max-w-7xl
          items-center justify-between px-4 py-4 sm:px-8">

          <div className="flex items-center gap-3">

            <div className="rounded-xl bg-accent
              p-2 text-background">

              <Activity size={24} />

            </div>

            <span className="text-xl font-black">
              Krikbuzz<span className="text-accent">Live</span>
            </span>

          </div>

          <div
            role="status"
            className="flex items-center gap-2 text-xs
              font-semibold">

            {status === 'live' ? (
              <>
                <Wifi size={16} className="text-accent" />
                <span className="text-accent">LIVE</span>
              </>
            ) : (
              <>
                <WifiOff size={16} className="text-amber-400"/>
                <span className="text-amber-400">
                  Reconnecting
                </span>
              </>
            )}

          </div>

        </div>

      </header>

      <main className="mx-auto max-w-7xl
        px-4 py-8 sm:px-8">

        <p className="mb-2 text-xs font-semibold
          uppercase tracking-[0.2em] text-accent">

          Match centre

        </p>

        <h1 className="mb-6 text-2xl font-bold sm:text-3xl">

          {match?.name || 'Live cricket'}

        </h1>

        {error && (
          <p role="alert" className="mb-5 rounded-xl
            bg-amber-500/10 p-4 text-sm text-amber-300">

            {error}

          </p>
        )}

        {!match ? (

          <div className="flex min-h-[300px] flex-col
            items-center justify-center gap-4
            rounded-3xl border border-slate-800
            bg-surface text-muted">

            <LoaderCircle
              size={32}
              className="animate-spin text-accent"
            />

            Connecting to the live match...

          </div>

        ) : (

          <div className="grid gap-6
            lg:grid-cols-[1.25fr_1fr]">

            <div className="min-w-0 space-y-6">

              <Scoreboard match={match} />
              <PredictionPanel
                match={match}
                session={session}
                live={status === 'live'}
              />
              <section className="rounded-3xl
                border border-slate-800 bg-surface p-5">

                <h2 className="mb-4 text-lg font-bold">
                  Batting scorecard
                </h2>
                <AskPanel session={session} />
                <div className="overflow-x-auto">

                  <table className="w-full text-left text-sm">

                    <thead className="text-xs text-muted">

                      <tr>
                        <th className="py-3">Batter</th>
                        <th>R</th>
                        <th>B</th>
                        <th>4s</th>
                        <th>6s</th>
                        <th>SR</th>
                      </tr>

                    </thead>

                    <tbody>

                      {Object.entries(
                        match.scoreboard.batters
                      ).map(([name, player]) => (

                        <tr
                          key={name}
                          className="border-t border-slate-800">

                          <td className="py-3 pr-3">

                            {name}

                            {name === match.scoreboard.striker &&
                              !player.out && (
                                <span className="text-accent">
                                  {' '}*
                                </span>
                              )}

                          </td>

                          <td className="font-bold">
                            {player.runs}
                          </td>

                          <td>{player.balls}</td>
                          <td>{player.fours}</td>
                          <td>{player.sixes}</td>

                          <td>
                            {player.balls
                              ? (
                                  player.runs /
                                  player.balls * 100
                                ).toFixed(1)
                              : '0.0'}
                          </td>

                        </tr>

                      ))}

                    </tbody>

                  </table>

                </div>

              </section>

            </div>

            <div className="min-w-0 space-y-6">

              <AuthPanel
                session={session}
                onSession={updateSession}
              />

              <Commentary balls={balls} />
              <Leaderboard
                entries={leaderboard}
                userId={session?.user.id}
              />
              <ChatPanel
                chat={chat}
                session={session}
                live={status === 'live'}
              />
            </div>

          </div>

        )}

      </main>

    </div>
  );
}