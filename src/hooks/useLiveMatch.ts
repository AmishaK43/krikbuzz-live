import { useEffect, useState } from 'react';

import { api } from '../services/api';

import type {
  Match,
  Ball,
  ChatMessage,
  LeaderboardEntry
} from '../types/match';

type ConnectionStatus =
  | 'connecting'
  | 'live'
  | 'reconnecting';

export function useLiveMatch() {

  const [match, setMatch] = useState<Match | null>(null);

  const [balls, setBalls] = useState<Ball[]>([]);

  const [chat, setChat] = useState<ChatMessage[]>([]);

  const [leaderboard, setLeaderboard] =
    useState<LeaderboardEntry[]>([]);

  const [status, setStatus] =
    useState<ConnectionStatus>('connecting');

  const [error, setError] = useState('');

  useEffect(() => {

    let active = true;
    let socket: WebSocket | null = null;
    let cursor: number | null = null;
    let retryDelay = 1000;
    let leaderboardVersion = 0;

    let timer: ReturnType<typeof setTimeout>;

    function mergeChat(message: ChatMessage) {
      setChat(previous => {
        if (previous.some(item => item.id === message.id)) {
          return previous;
        }

        return [...previous, message]
          .sort((a, b) =>
            a.createdAt.localeCompare(b.createdAt)
          )
          .slice(-50);
      });
    }

    async function refreshCommunity() {

      const version = leaderboardVersion;

      try {
        const result = await api<{
          leaderboard: LeaderboardEntry[];
        }>('/matches/demo/leaderboard');

        if (active && version === leaderboardVersion) {
          setLeaderboard(result.leaderboard);
        }
      } catch {
        // Preserve the existing leaderboard.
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

      setStatus('reconnecting');

      timer = setTimeout(connect, retryDelay);

      retryDelay = Math.min(retryDelay * 2, 10000);
    }

    async function connect() {

      if (!active) return;

      try {

        if (cursor === null) {

          const snapshot = await api<{
            match: Match;
            balls: Ball[];
          }>('/matches/demo/recent');

          if (!active) return;

          cursor = snapshot.match.seq;

          setMatch(snapshot.match);
          setBalls(snapshot.balls);
        }

        const protocol =
          window.location.protocol === 'https:'
            ? 'wss:'
            : 'ws:';

        socket = new WebSocket(
          `${protocol}//${window.location.host}` +
          `/ws?matchId=demo&since=${cursor}`
        );

        socket.onmessage = message => {

          if (!active) return;

          const event = JSON.parse(message.data);

          if (event.type === 'ball') {

            if (event.seq <= cursor!) return;

            if (event.seq !== cursor! + 1) {
              socket?.close();
              return;
            }

            const ball = event as Ball;

            cursor = ball.seq;

            setMatch(previous => previous ? {
              ...previous,
              seq: ball.seq,
              scoreboard: ball.scoreboard,
              predictionTarget: ball.predictionTarget
            } : previous);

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
                      commentary: event.commentary,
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
            setLeaderboard(event.leaderboard);
          }

          if (event.type === 'ready') {
            retryDelay = 1000;
            setStatus('live');
            setError('');

            void refreshCommunity();
          }
        };

        socket.onerror = () => {
          setError('Connection interrupted. Reconnecting...');
        };

        socket.onclose = event => {

          if (!active) return;

          if (event.code === 1008) {
            cursor = null;
          }

          retry();
        };

      } catch (err) {

        if (!active) return;

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to connect'
        );

        retry();
      }
    }

    void connect();

    return () => {
      active = false;
      clearTimeout(timer);
      socket?.close();
    };

  }, []);

  return {
    match,
    balls,
    chat,
    leaderboard,
    status,
    error
  };
}