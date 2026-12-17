import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createFloatingMotionState,
  stepFloatingMotion,
  type FloatingBounds,
} from './floatingMotion';

const BOUNDS: FloatingBounds = {
  minX: 12,
  maxX: 900,
  minY: 12,
  maxY: 600,
};

describe('floatingMotion', () => {
  it('moves strictly along a horizontal line at placed y when mode is h', () => {
    let state = createFloatingMotionState(240, 315, 'h', BOUNDS);
    for (let i = 0; i < 120; i += 1) {
      const next = stepFloatingMotion(state, 0.05, BOUNDS, 120);
      assert.equal(next.y, 315);
      assert.ok(next.x >= BOUNDS.minX && next.x <= BOUNDS.maxX);
      state = next;
    }
    assert.notEqual(state.x, 240);
  });

  it('moves strictly along a vertical line at placed x when mode is v', () => {
    let state = createFloatingMotionState(410, 180, 'v', BOUNDS);
    for (let i = 0; i < 120; i += 1) {
      const next = stepFloatingMotion(state, 0.05, BOUNDS, 120);
      assert.equal(next.x, 410);
      assert.ok(next.y >= BOUNDS.minY && next.y <= BOUNDS.maxY);
      state = next;
    }
    assert.notEqual(state.y, 180);
  });

  it('never moves diagonally in vh mode — every tick changes at most one axis', () => {
    let state = createFloatingMotionState(180, 140, 'vh', BOUNDS);
    let sawHorizontalLeg = false;
    let sawVerticalLeg = false;

    for (let i = 0; i < 200; i += 1) {
      const next = stepFloatingMotion(state, 0.05, BOUNDS, 120);
      const dx = Math.abs(next.x - state.x);
      const dy = Math.abs(next.y - state.y);
      assert.ok(dx === 0 || dy === 0, `Diagonal move detected: dx=${dx}, dy=${dy}`);
      if (dx > 0) sawHorizontalLeg = true;
      if (dy > 0) sawVerticalLeg = true;
      assert.ok(next.x >= BOUNDS.minX && next.x <= BOUNDS.maxX);
      assert.ok(next.y >= BOUNDS.minY && next.y <= BOUNDS.maxY);
      state = next;
    }

    assert.ok(sawHorizontalLeg, 'Expected horizontal patrol segments');
    assert.ok(sawVerticalLeg, 'Expected vertical patrol segments');
  });

  it('stays stationary when mode is pinned', () => {
    const state = createFloatingMotionState(333, 222, 'pinned', BOUNDS);
    const next = stepFloatingMotion(state, 0.05, BOUNDS, 120);
    assert.equal(next.x, 333);
    assert.equal(next.y, 222);
  });
});
