import { useEffect, useState } from 'react';

import { api } from '../services/api';

import type {
  Match,
  Ball,
  ChatMessage,
  LeaderboardEntry,
  InningsSummary
} from '../types/match';

type ConnectionStatus =
  | 'connecting'
  | 'live'
  | 'reconnecting'
  | 'offline';

const CACHE_KEY = 'krikbuzz-scorecard-v1';

interface SavedScorecard {
  match: Match;
  savedAt: number;
}

function loadScorecard(): SavedScorecard | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);

    if (!raw) return null;

    const data = JSON.parse(raw);

    if (
      data.match?.id !== 'demo' ||
      !Number.isInteger(data.match.seq) ||
      !data.match.scoreboard ||
      !Number.isFinite(data.savedAt)
    ) {
      return null;
    }

    return data;

  } catch {
    return null;
  }
}

function saveScorecard(match: Match): number {
  const savedAt = Date.now();

  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        match,
        savedAt
      })
    );
  } catch {
    // Preserve live functionality.
  }

  return savedAt;
}

export function useLiveMatch() {

  const [cached] = useState(loadScorecard);

  const [match, setMatch] =
    useState<Match | null>(
      cached?.match ?? null
    );

  const [savedAt, setSavedAt] =
    useState<number | null>(
      cached?.savedAt ?? null
    );

  const [balls, setBalls] =
    useState<Ball[]>([]);

  const [chat, setChat] =
    useState<ChatMessage[]>([]);

  const [leaderboard, setLeaderboard] =
    useState<LeaderboardEntry[]>([]);

  const [summaries, setSummaries] =
    useState<InningsSummary[]>([]);

  const [status, setStatus] =
    useState<ConnectionStatus>(
      navigator.onLine
        ? 'connecting'
        : 'offline'
    );

  const [error, setError] =
    useState('');

  useEffect(() => {

    let active = true;
    let connecting = false;

    let socket: WebSocket | null = null;

    let cursor: number | null = null;

    let currentMatch: Match | null =
      cached?.match ?? null;

    let retryDelay = 1000;
    let leaderboardVersion = 0;
    let generation = 0;

    let timer:
      | ReturnType<typeof setTimeout>
      | undefined;

    function updateMatch(value: Match) {
      currentMatch = value;

      setMatch(value);

      setSavedAt(
        saveScorecard(value)
      );
    }

    function mergeChat(message: ChatMessage) {

      setChat(previous => {

        if (
          previous.some(
            item => item.id === message.id
          )
        ) {
          return previous;
        }

        return [...previous, message]
          .sort((a, b) =>
            a.createdAt.localeCompare(
              b.createdAt
            )
          )
          .slice(-50);
      });
    }

    // Merge summaries without duplicates.
    function mergeSummaries(
      incoming: InningsSummary[]
    ) {

      setSummaries(previous => {

        const merged =
          new Map<string, InningsSummary>();

        for (const item of [
          ...previous,
          ...incoming
        ]) {

          const key =
            `${item.matchId}-${item.cycle}-${item.innings}`;

          const existing = merged.get(key);

          // Never replace an AI summary
          // with an older fallback summary.
          if (
            existing?.source === 'ai' &&
            item.source === 'fallback'
          ) {
            continue;
          }

          merged.set(key, item);
        }

        return Array.from(merged.values())
          .sort((a, b) =>
            b.cycle - a.cycle ||
            b.innings - a.innings
          )
          .slice(0, 6);
      });
    }

    async function refreshSummaries() {

      try {

        const result = await api<{
          summaries: InningsSummary[];
        }>('/matches/demo/summaries');

        if (active) {
          mergeSummaries(result.summaries);
        }

      } catch {
        // Preserve existing summaries.
      }
    }

    async function refreshCommunity() {

      const version = leaderboardVersion;

      try {
        const result = await api<{
          leaderboard: LeaderboardEntry[];
        }>('/matches/demo/leaderboard');

        if (
          active &&
          version === leaderboardVersion
        ) {
          setLeaderboard(
            result.leaderboard
          );
        }

      } catch {
        // Preserve existing leaderboard.
      }

      try {
        const result = await api<{
          messages: ChatMessage[];
        }>('/matches/demo/chat');

        if (active) {
          for (const message of result.messages) {
            mergeChat(message);
          }
        }

      } catch {
        // Preserve existing messages.
      }
    }

    function retry() {
      if (!active) return;

      clearTimeout(timer);

      if (!navigator.onLine) {
        setStatus('offline');
        return;
      }

      setStatus('reconnecting');

      timer = setTimeout(
        () => void connect(),
        retryDelay
      );

      retryDelay = Math.min(
        retryDelay * 2,
        10000
      );
    }

    async function connect() {

      if (!active || connecting) return;

      if (!navigator.onLine) {
        setStatus('offline');
        return;
      }

      if (
        socket &&
        (
          socket.readyState === WebSocket.OPEN ||
          socket.readyState === WebSocket.CONNECTING
        )
      ) {
        return;
      }

      connecting = true;

      const attempt = ++generation;

      try {

        if (cursor === null) {

          const snapshot = await api<{
            match: Match;
            balls: Ball[];
          }>('/matches/demo/recent');

          if (
            !active ||
            attempt !== generation ||
            !navigator.onLine
          ) {
            return;
          }

          cursor = snapshot.match.seq;

          updateMatch(snapshot.match);

          setBalls(snapshot.balls);
        }

        const protocol =
          window.location.protocol === 'https:'
            ? 'wss:'
            : 'ws:';

        const connection = new WebSocket(
          `${protocol}//${window.location.host}` +
          `/ws?matchId=demo&since=${cursor}`
        );

        socket = connection;

        connection.onmessage = message => {

          if (
            !active ||
            socket !== connection
          ) {
            return;
          }

          try {

            const event = JSON.parse(
              message.data
            );

            if (event.type === 'ball') {

              if (
                !Number.isInteger(event.seq) ||
                cursor === null
              ) {
                connection.close();
                return;
              }

              if (event.seq <= cursor) return;

              if (event.seq !== cursor + 1) {
                connection.close();
                return;
              }

              const ball = event as Ball;

              cursor = ball.seq;

              if (currentMatch) {
                updateMatch({
                  ...currentMatch,
                  seq: ball.seq,
                  scoreboard: ball.scoreboard,
                  predictionTarget:
                    ball.predictionTarget
                });
              }

              setBalls(previous =>
                [...previous, ball].slice(-40)
              );
            }

            if (event.type === 'commentary') {

              setBalls(previous =>
                previous.map(ball =>
                  ball.seq === event.seq
                    ? {
                        ...ball,
                        commentary:
                          event.commentary,
                        commentarySource: 'ai'
                      }
                    : ball
                )
              );
            }

            if (event.type === 'chat') {
              mergeChat(event.message);
            }

            if (event.type === 'leaderboard') {

              leaderboardVersion++;

              setLeaderboard(
                event.leaderboard
              );
            }

            // Receive new innings summaries.
            if (event.type === 'summary') {
              void refreshSummaries();
            }

            if (event.type === 'ready') {

              if (event.seq !== cursor) {
                connection.close();
                return;
              }

              retryDelay = 1000;

              setStatus('live');
              setError('');

              void refreshCommunity();

              // Recover summaries missed
              // during disconnection.
              void refreshSummaries();
            }

          } catch {
            connection.close();
          }
        };

        connection.onerror = () => {

          if (
            !active ||
            socket !== connection
          ) return;

          setError(
            'Connection interrupted. Reconnecting...'
          );
        };

        connection.onclose = event => {

          if (
            !active ||
            socket !== connection
          ) return;

          socket = null;

          if (event.code === 1008) {
            cursor = null;
          }

          retry();
        };

      } catch (err) {

        if (
          !active ||
          attempt !== generation
        ) return;

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to connect'
        );

        retry();

      } finally {

        if (attempt === generation) {
          connecting = false;
        }
      }
    }

    function handleOffline() {

      generation++;

      connecting = false;

      clearTimeout(timer);

      setStatus('offline');
      setError('');

      const previousSocket = socket;

      socket = null;

      previousSocket?.close();
    }

    function handleOnline() {

      if (!active) return;

      clearTimeout(timer);

      retryDelay = 1000;

      setStatus('reconnecting');

      void connect();
    }

    window.addEventListener(
      'online',
      handleOnline
    );

    window.addEventListener(
      'offline',
      handleOffline
    );

    void connect();

    return () => {

      active = false;

      generation++;

      clearTimeout(timer);

      window.removeEventListener(
        'online',
        handleOnline
      );

      window.removeEventListener(
        'offline',
        handleOffline
      );

      socket?.close();
    };

  }, [cached]);

  return {
    match,
    balls,
    chat,
    leaderboard,
    summaries,
    status,
    error,
    savedAt
  };
}