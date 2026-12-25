import PushToggle from './components/PushToggle';
import {
  Activity,
  Wifi,
  WifiOff,
  LoaderCircle,
  Radio,
  Target,
  Trophy,
  MessageCircle,
  Sparkles,
  UserRound,
  List
} from 'lucide-react';

import { useState } from 'react';
import type { Session } from './types/match';

import { useLiveMatch } from './hooks/useLiveMatch';

import AuthPanel from './components/AuthPanel';
import Leaderboard from './components/Leaderboard';
import Scoreboard from './components/Scoreboard';
import Commentary from './components/Commentary';
import PredictionPanel from './components/PredictionPanel';
import ChatPanel from './components/ChatPanel';
import AskPanel from './components/AskPanel';
import InningsInsights from './components/InningsInsights';
const navigation = [
  { label: 'Live Score', id: 'score', icon: Activity },
  { label: 'Commentary', id: 'commentary', icon: List },
  { label: 'Predict', id: 'predict', icon: Target },
  { label: 'Leaderboard', id: 'leaderboard', icon: Trophy },
  { label: 'Fan Chat', id: 'chat', icon: MessageCircle },
  { label: 'Ask AI', id: 'ask', icon: Sparkles },
  { label: 'Insights', id: 'insights', icon: Sparkles },
  { label: 'Account', id: 'account', icon: UserRound }
];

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

    try {
      if (value) {
        sessionStorage.setItem(
          'krikbuzz-session',
          JSON.stringify(value)
        );
      } else {
        sessionStorage.removeItem('krikbuzz-session');
      }
    } catch {
      // The current session remains usable if storage is unavailable.
    }
  }

  const {
    match,
    balls,
    leaderboard,
    chat,
    summaries,
    status,
    error,
    savedAt
  } = useLiveMatch();

  const isLive = status === 'live';
  const isOffline = status === 'offline';

  return (
    <div className="min-h-screen bg-background">

      <a
        href="#main-content"
        className="sr-only z-50 rounded-lg bg-accent p-3 text-black focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to match content
      </a>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-background/95 backdrop-blur-xl">

        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-8">

          {/* Brand */}
          <a
            href="#main-content"
            className="flex min-w-0 items-center gap-2 sm:gap-3"
          >
            <div className="shrink-0 rounded-xl bg-accent p-2 text-background">
              <Activity size={23} />
            </div>

            <span className="text-lg font-black tracking-tight sm:text-xl">
              Krikbuzz
              <span className="text-accent">Live</span>
            </span>
          </a>

          <div className="flex shrink-0 items-center gap-3">

            {/* Connection status */}
            <div
              role="status"
              className={`flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold ${
                isLive
                  ? 'border-accent/20 bg-accent/10 text-accent'
                  : 'border-amber-500/20 bg-amber-500/10 text-amber-400'
              }`}
            >
              {isLive ? (
                <>
                  <Wifi size={14} className="live-pulse" />
                  <span>LIVE</span>
                </>
              ) : status === 'connecting' ? (
                <>
                  <LoaderCircle
                    size={14}
                    className="animate-spin"
                  />
                  <span>Connecting</span>
                </>
              ) : (
                <>
                  <WifiOff size={14} />
                  <span>
                    {isOffline ? 'OFFLINE' : 'Reconnecting'}
                  </span>
                </>
              )}
            </div>

            {session && (
              <a
                href="#account"
                aria-label="Your fan account"
                className="hidden max-w-[160px] items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-sm hover:border-accent sm:flex"
              >
                <UserRound size={16} className="shrink-0 text-accent" />

                <span className="truncate">
                  {session.user.name}
                </span>
              </a>
            )}

          </div>
        </div>

        {/* Quick navigation */}
        {match && (
          <nav
            aria-label="Match navigation"
            className="border-t border-white/5"
          >
            <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 py-2 sm:gap-3 sm:px-8">

              {navigation.map(item => {
                const Icon = item.icon;

                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium text-muted hover:bg-white/5 hover:text-accent sm:text-sm"
                  >
                    <Icon size={15} />
                    {item.label}
                  </a>
                );
              })}

            </div>
          </nav>
        )}

      </header>

      {/* Main content */}
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-7xl scroll-mt-36 px-4 py-6 sm:px-8 sm:py-8"
      >

        {/* Match heading */}
        <div className="mb-6">

          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-muted">
              5-over cricket
            </span>

            <span className="flex items-center gap-2 rounded-full bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
              <Radio size={13} />
              Demo simulation
            </span>
          </div>

          <h1 className="text-2xl font-black tracking-tight sm:text-4xl">
            {match?.name || 'Live cricket'}
          </h1>

        </div>
        {!isLive && match && savedAt && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4"
          >
            <p className="text-sm font-bold text-amber-400">
              {isOffline
              ? 'Offline scorecard'
              : 'Showing last received scorecard'}
            </p>

            <p className="mt-1 text-xs text-muted">
              Last updated: {new Date(savedAt).toLocaleString()}
              {' · '}
              Live updates will resume when connected.
            </p>
          </div>
        )}
        {/* Error state */}
        {error && (
          <p
            role="alert"
            className="mb-5 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-300"
          >
            {error}
          </p>
        )}

        {/* Loading state */}
        {!match ? (
          <div
            role="status"
            className="flex min-h-[300px] flex-col items-center justify-center gap-4 rounded-3xl border border-white/10 bg-surface text-muted"
          >
            <LoaderCircle
              size={32}
              className="animate-spin text-accent"
            />

            Connecting to the live match...
          </div>
        ) : (

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">

            {/* Main match column */}
            <div className="min-w-0 space-y-6">

              <div id="score" tabIndex={-1} className="scroll-mt-36">
                <Scoreboard match={match} />
              </div>

              <div id="predict" tabIndex={-1} className="scroll-mt-36">
                <PredictionPanel
                  match={match}
                  session={session}
                  live={isLive}
                />
              </div>

              {/* Batting scorecard */}
              <section className="rounded-3xl border border-white/10 bg-surface p-4 sm:p-5">

                <div className="mb-4 flex items-center gap-2">

                  <Activity
                    size={18}
                    className="text-accent"
                  />

                  <h2 className="text-lg font-bold">
                    Batting scorecard
                  </h2>

                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums sm:text-sm">

                    <caption className="sr-only">
                      Current innings batting statistics
                    </caption>

                    <thead className="text-xs text-muted">

                      <tr className="bg-background/60">
                        <th scope="col" className="rounded-l-lg px-2 py-3">
                          Batter
                        </th>
                        <th scope="col" className="px-1">R</th>
                        <th scope="col" className="px-1">B</th>
                        <th scope="col" className="px-1">4s</th>
                        <th scope="col" className="px-1">6s</th>
                        <th scope="col" className="rounded-r-lg px-1">SR</th>
                      </tr>

                    </thead>

                    <tbody>

                      {Object.entries(
                        match.scoreboard.batters
                      ).map(([name, player]) => {

                        const isStriker =
                          name === match.scoreboard.striker &&
                          !player.out;

                        return (
                          <tr
                            key={name}
                            className={`border-b border-white/5 ${
                              isStriker ? 'bg-accent/5' : ''
                            }`}
                          >
                            <th
                              scope="row"
                              className="px-2 py-3 text-left font-medium"
                            >
                              {name}

                              {isStriker && (
                                <span
                                  aria-label="Current striker"
                                  className="text-accent"
                                >
                                  {' '}*
                                </span>
                              )}
                            </th>

                            <td className="px-1 font-bold">
                              {player.runs}
                            </td>

                            <td className="px-1">
                              {player.balls}
                            </td>

                            <td className="px-1">
                              {player.fours}
                            </td>

                            <td className="px-1">
                              {player.sixes}
                            </td>

                            <td className="px-1 text-muted">
                              {player.balls
                                ? (
                                    player.runs /
                                    player.balls *
                                    100
                                  ).toFixed(1)
                                : '0.0'}
                            </td>

                          </tr>
                        );
                      })}

                    </tbody>
                  </table>
                </div>

              </section>
              {/* Automatic innings insights */}
              <InningsInsights summaries={summaries} />
              {/* Independent AI assistant card */}
              <div id="ask" tabIndex={-1} className="scroll-mt-36">
                {isOffline ? (
                  <section className="rounded-2xl border border-white/10 bg-surface p-5">
                    <h2 className="font-bold">Ask the Match</h2>

                    <p className="mt-2 text-sm text-muted">
                      Connect to the internet to ask match questions.
                    </p>
                  </section>
                ) : (
                  <AskPanel session={session} />
                )}
              </div>

            </div>

            {/* Fan interaction column */}
            <div className="min-w-0 space-y-6">

              <div id="account" tabIndex={-1} className="scroll-mt-36">
                <AuthPanel
                  session={session}
                  onSession={updateSession}
                />
                <PushToggle
                  key={session?.user.id ?? 'guest'}
                  session={session}
                  live={isLive}
                />
              </div>

              <div id="commentary" tabIndex={-1} className="scroll-mt-36">
                <Commentary balls={balls} />
              </div>

              <div id="leaderboard" tabIndex={-1} className="scroll-mt-36">
                <Leaderboard
                  entries={leaderboard}
                  userId={session?.user.id}
                />
              </div>

              <div id="chat" tabIndex={-1} className="scroll-mt-36">
                <ChatPanel
                  chat={chat}
                  session={session}
                  live={isLive}
                />
              </div>

            </div>

          </div>
        )}

      </main>

      {/* Footer */}
      <footer className="mt-8 border-t border-white/5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-muted sm:px-8">

          <span className="font-semibold">
            Krikbuzz<span className="text-accent">Live</span>
          </span>

          <span>
            All match events are simulated.
          </span>

        </div>
      </footer>

    </div>
  );
}