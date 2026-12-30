import { describe, it, expect } from 'vitest';

import {
  initialState,
  applyBall,
  getPredictionTarget
} from '../server/engine/cricket.js';

import {
  encodeBallPayload,
  decodeBallPayload
} from '../server/utils/ballPayload.js';

describe('Ball payload compression', () => {

  it('supports existing uncompressed records', () => {
    const payload = {
      seq: 1,
      outcome: '4'
    };

    expect(decodeBallPayload(payload))
      .toEqual(payload);
  });

  it('preserves deliveries and reduces storage', () => {
    let state = initialState();

    let originalBytes = 0;
    let storedBytes = 0;

    const count = 300;

    for (let seq = 1; seq <= count; seq++) {
      const result = applyBall(state, seq);

      state = result.state;

      const event = result.event;

      event.predictionTarget =
        getPredictionTarget(state);

      const payload = JSON.parse(
        JSON.stringify(event)
      );

      const encoded = encodeBallPayload(payload);

      expect(decodeBallPayload(encoded))
        .toEqual(payload);

      originalBytes += Buffer.byteLength(
        JSON.stringify(payload)
      );

      storedBytes += Buffer.byteLength(
        JSON.stringify(encoded)
      );
    }

    console.log({
      deliveries: count,
      originalAverageBytes:
        Math.round(originalBytes / count),
      compressedAverageBytes:
        Math.round(storedBytes / count),
      storageSavings:
        (100 * (1 - storedBytes / originalBytes))
          .toFixed(2) + '%'
    });

    expect(storedBytes).toBeLessThan(originalBytes);
  });

});