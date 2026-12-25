export interface Team {
  name: string;
  short: string;
  color: string;
}

export interface Batter {
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
}

export interface Bowler {
  runs: number;
  balls: number;
  wickets: number;
}

export interface PredictionTarget {
  cycle: number;
  innings: number;
  over: number;
}

export interface InningsSummary {
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: number;
  batters: Record<string, Batter>;
  bowlers: Record<string, Bowler>;
}

export interface Scoreboard {
  cycle: number;
  innings: number;
  phase: string;
  team: string;
  teamName: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: number;
  freeHit: boolean;
  target: number | null;
  striker: string;
  nonStriker: string;
  batters: Record<string, Batter>;
  bowlers: Record<string, Bowler>;
  first: InningsSummary | null;
  second: InningsSummary | null;
  recent: {
    seq: number;
    over: number;
    outcome: string;
  }[];
}

export interface Match {
  id: string;
  name: string;
  status: string;
  format: string;
  maxOvers: number;
  seq: number;
  teams: Team[];
  scoreboard: Scoreboard;
  predictionTarget: PredictionTarget;
}

export interface Ball {
  type: 'ball';
  seq: number;
  cycle: number;
  innings: number;
  over: number;
  ballInOver: number;
  outcome: string;
  runs: number;
  legal: boolean;
  wicket: boolean;
  batter: string;
  bowler: string;
  commentary: string;
  commentarySource: 'ai' | 'fallback';
  timestamp: string;
  scoreboard: Scoreboard;
  predictionTarget: PredictionTarget;
}

export interface ChatMessage {
  id: string;
  text: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
  };
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  predictions: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'fan' | 'admin';
}

export interface Session {
  token: string;
  user: User;
}

export interface InningsSummary {
  id: string;
  matchId: string;
  cycle: number;
  innings: number;
  summary: string;
  highlights: string[];
  source: 'ai' | 'fallback';
  createdAt: string;
}