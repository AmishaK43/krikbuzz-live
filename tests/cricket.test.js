import { describe, it, expect } from 'vitest';

import {
  initialState,
  applyBall,
  getBucket,
  predictionPoints,
  generateOutcome
} from '../server/engine/cricket.js';

describe('Cricket scoring engine', () => {

  it('adds four runs from a boundary', () => {
    const { state } = applyBall(initialState(), 1, '4');

    expect(state.runs).toBe(4);
    expect(state.legalBalls).toBe(1);
  });

  it('wide adds an extra but not a legal ball', () => {
    const { state } = applyBall(initialState(), 1, 'WD');

    expect(state.runs).toBe(1);
    expect(state.extras).toBe(1);
    expect(state.legalBalls).toBe(0);
  });

  it('no-ball creates a free hit', () => {
    const { state } = applyBall(initialState(), 1, 'NB');

    expect(state.freeHit).toBe(true);
    expect(state.legalBalls).toBe(0);
  });

  it('prevents a bowled dismissal on a free hit', () => {
    let { state } = applyBall(initialState(), 1, 'NB');

    const result = applyBall(state, 2, 'W');

    expect(result.state.wickets).toBe(0);
    expect(result.state.legalBalls).toBe(1);
  });

  it('completes an over after six legal balls', () => {
    let state = initialState();

    for (let i = 1; i <= 5; i++) {
      state = applyBall(state, i, '1').state;
    }

    state = applyBall(state, 6, 'WD').state;

    const result = applyBall(state, 7, '4');

    expect(result.event.scoreboard.overs).toBe('1.0');
    expect(result.completedOver.runs).toBe(10);
    expect(result.completedOver.bucket).toBe('6-10');
  });

  it('records a wicket correctly', () => {
    const { state } = applyBall(initialState(), 1, 'W');

    expect(state.wickets).toBe(1);
    expect(state.legalBalls).toBe(1);
  });

  it('calculates run buckets correctly', () => {
    expect(getBucket(5)).toBe('0-5');
    expect(getBucket(6)).toBe('6-10');
    expect(getBucket(10)).toBe('6-10');
    expect(getBucket(11)).toBe('11+');
  });

  it('awards prediction points correctly', () => {
    expect(predictionPoints('0-5', '0-5')).toBe(10);
    expect(predictionPoints('0-5', '6-10')).toBe(3);
    expect(predictionPoints('0-5', '11+')).toBe(0);
  });

  it('produces deterministic simulation outcomes', () => {
    expect(generateOutcome(100)).toBe(generateOutcome(100));
  });

  it('starts a new innings after five overs', () => {
    let state = initialState();

    for (let i = 1; i <= 30; i++) {
      state = applyBall(state, i, '1').state;
    }

    expect(state.phase).toBe('innings-break');

    const next = applyBall(state, 31, '1');

    expect(next.state.innings).toBe(2);
    expect(next.state.runs).toBe(1);
    expect(next.event.seq).toBe(31);
  });

});