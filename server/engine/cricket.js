import { TEAMS, MAX_OVERS } from './teams.js';

export const OUTCOMES = [
  '0', '1', '2', '3', '4', '6',
  'W', 'WD', 'NB'
];

function freshInnings() {
  return {
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: 0,
    overRuns: 0,
    overDeliveries: 0,
    striker: 0,
    nonStriker: 1,
    nextBatter: 2,
    freeHit: false,
    batters: {},
    bowlers: {},
    recent: []
  };
}

export function initialState(cycle = 1) {
  return {
    cycle,
    innings: 1,
    phase: 'playing',
    first: null,
    second: null,
    ...freshInnings()
  };
}

export function prepareState(state) {
  if (state.phase === 'match-break') {
    return initialState(state.cycle + 1);
  }

  if (state.phase === 'innings-break') {
    return {
      ...state,
      ...freshInnings(),
      innings: 2,
      phase: 'playing'
    };
  }

  return state;
}

export function getBucket(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function predictionPoints(guess, actual) {
  const buckets = ['0-5', '6-10', '11+'];

  const distance = Math.abs(
    buckets.indexOf(guess) - buckets.indexOf(actual)
  );

  if (distance === 0) return 10;
  if (distance === 1) return 3;
  return 0;
}

export function generateOutcome(seq) {
  let number = Math.imul(seq, 0x9e3779b1);

  number ^= number >>> 16;
  number = Math.imul(number, 0x85ebca6b);
  number ^= number >>> 13;

  const value = (number >>> 0) % 100;

  if (value < 5) return 'W';
  if (value < 9) return 'WD';
  if (value < 11) return 'NB';
  if (value < 33) return '0';
  if (value < 60) return '1';
  if (value < 73) return '2';
  if (value < 76) return '3';
  if (value < 92) return '4';

  return '6';
}

export function getScoreboard(state) {
  const team = TEAMS[state.innings - 1];

  return {
    cycle: state.cycle,
    innings: state.innings,
    phase: state.phase,
    team: team.short,
    teamName: team.name,
    runs: state.runs,
    wickets: state.wickets,
    legalBalls: state.legalBalls,

    overs:
      Math.floor(state.legalBalls / 6) +
      '.' +
      state.legalBalls % 6,

    runRate: state.legalBalls
      ? Number(
          (state.runs * 6 / state.legalBalls).toFixed(2)
        )
      : 0,

    extras: state.extras,
    freeHit: state.freeHit,
    target: state.innings === 2
      ? state.first.runs + 1
      : null,

    striker: team.players[state.striker],
    nonStriker: team.players[state.nonStriker],
    batters: state.batters,
    bowlers: state.bowlers,
    recent: state.recent,
    first: state.first,
    second: state.second
  };
}

export function applyBall(
  previousState,
  seq,
  outcome = generateOutcome(seq)
) {
  const state = structuredClone(
    prepareState(previousState)
  );

  if (!OUTCOMES.includes(outcome)) {
    throw new Error('Invalid ball outcome');
  }

  // W represents a bowled dismissal.
  // Bowled is not permitted on a free hit.
  if (state.freeHit && outcome === 'W') {
    outcome = '0';
  }

  const over = Math.floor(state.legalBalls / 6) + 1;
  const ballInOver = state.legalBalls % 6 + 1;

  const battingTeam = TEAMS[state.innings - 1];
  const bowlingTeam = TEAMS[2 - state.innings];

  const batter = battingTeam.players[state.striker];
  const bowler = bowlingTeam.players[6 + (over - 1) % 5];

  const legal = outcome !== 'WD' && outcome !== 'NB';
  const wicket = outcome === 'W';

  const batRuns = ['0', '1', '2', '3', '4', '6'].includes(outcome)
    ? Number(outcome)
    : 0;

  const extras = legal ? 0 : 1;
  const runs = batRuns + extras;

  state.runs += runs;
  state.extras += extras;
  state.overRuns += runs;
  state.overDeliveries++;

  const battingStats = state.batters[batter] ??= {
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    out: false
  };

  const bowlingStats = state.bowlers[bowler] ??= {
    runs: 0,
    balls: 0,
    wickets: 0
  };

  battingStats.runs += batRuns;
  bowlingStats.runs += runs;

  if (legal) {
    state.legalBalls++;
    battingStats.balls++;
    bowlingStats.balls++;
    state.freeHit = false;
  }

  if (outcome === 'NB') {
    state.freeHit = true;
  }

  if (outcome === '4') battingStats.fours++;
  if (outcome === '6') battingStats.sixes++;

  if (wicket) {
    state.wickets++;
    battingStats.out = true;
    bowlingStats.wickets++;

    if (state.nextBatter < 11) {
      state.striker = state.nextBatter++;
    }
  }

  if (batRuns % 2 === 1) {
    [state.striker, state.nonStriker] =
      [state.nonStriker, state.striker];
  }

  const overEnded =
    legal && state.legalBalls % 6 === 0;

  if (overEnded) {
    [state.striker, state.nonStriker] =
      [state.nonStriker, state.striker];
  }

  const inningsEnded =
    state.wickets === 10 ||
    state.legalBalls >= MAX_OVERS * 6 ||
    (
      state.innings === 2 &&
      state.runs > state.first.runs
    );

  const completedOver =
    overEnded || inningsEnded
      ? {
          cycle: state.cycle,
          innings: state.innings,
          over,
          runs: state.overRuns,
          bucket: getBucket(state.overRuns)
        }
      : null;

  if (completedOver) {
    state.overRuns = 0;
    state.overDeliveries = 0;
  }

  state.recent = [
    ...state.recent,
    { seq, over, outcome }
  ].slice(-12);

  if (inningsEnded) {
    const summary = {
      runs: state.runs,
      wickets: state.wickets,
      legalBalls: state.legalBalls,
      extras: state.extras,
      batters: state.batters,
      bowlers: state.bowlers
    };

    if (state.innings === 1) {
      state.first = summary;
      state.phase = 'innings-break';
    } else {
      state.second = summary;
      state.phase = 'match-break';
    }
  }

  const event = {
    type: 'ball',
    matchId: 'demo',
    seq,
    cycle: state.cycle,
    innings: state.innings,
    over,
    ballInOver,
    outcome,
    legal,
    wicket,
    runs,
    batRuns,
    extras,
    batter,
    bowler,
    scoreboard: getScoreboard(state),
    completedOver,
    inningsEnded
  };

  return {
    state,
    event,
    completedOver
  };
}
export function getPredictionTarget(previousState) {
  const state = prepareState(previousState);

  let over = Math.floor(state.legalBalls / 6) + 1;

  if (state.overDeliveries > 0) {
    over++;
  }

  if (over <= MAX_OVERS) {
    return {
      cycle: state.cycle,
      innings: state.innings,
      over
    };
  }

  if (state.innings === 1) {
    return {
      cycle: state.cycle,
      innings: 2,
      over: 1
    };
  }

  return {
    cycle: state.cycle + 1,
    innings: 1,
    over: 1
  };
}