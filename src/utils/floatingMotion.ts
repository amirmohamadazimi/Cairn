import type { FloatingMotionMode } from '../types/focus';

export interface FloatingMotionState {
  x: number;
  y: number;
  axis: 'h' | 'v';
  dirH: 1 | -1;
  dirV: 1 | -1;
  legDistance: number;
  legTarget: number;
  mode: FloatingMotionMode;
}

export interface FloatingBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const DEFAULT_LEG_TARGET_H = 220;
const DEFAULT_LEG_TARGET_V = 160;

export function clampFloatingPosition(
  x: number,
  y: number,
  bounds: FloatingBounds
): { x: number; y: number } {
  const safeMaxX = Math.max(bounds.minX, bounds.maxX);
  const safeMaxY = Math.max(bounds.minY, bounds.maxY);
  return {
    x: Math.min(safeMaxX, Math.max(bounds.minX, x)),
    y: Math.min(safeMaxY, Math.max(bounds.minY, y)),
  };
}

export function createFloatingMotionState(
  x: number,
  y: number,
  mode: FloatingMotionMode,
  bounds?: FloatingBounds
): FloatingMotionState {
  const clamped = bounds ? clampFloatingPosition(x, y, bounds) : { x, y };
  const centerX = bounds ? (bounds.minX + bounds.maxX) / 2 : clamped.x;
  const centerY = bounds ? (bounds.minY + bounds.maxY) / 2 : clamped.y;

  const dirH: 1 | -1 = clamped.x <= centerX ? 1 : -1;
  const dirV: 1 | -1 = clamped.y <= centerY ? 1 : -1;

  return {
    x: clamped.x,
    y: clamped.y,
    axis: mode === 'v' ? 'v' : 'h',
    dirH,
    dirV,
    legDistance: 0,
    legTarget: mode === 'v' ? DEFAULT_LEG_TARGET_V : DEFAULT_LEG_TARGET_H,
    mode,
  };
}

export function stepFloatingMotion(
  state: FloatingMotionState,
  dtSeconds: number,
  bounds: FloatingBounds,
  speedPxPerSec = 92
): FloatingMotionState {
  const clamped = clampFloatingPosition(state.x, state.y, bounds);
  if (state.mode === 'pinned' || dtSeconds <= 0) {
    return {
      ...state,
      x: clamped.x,
      y: clamped.y,
    };
  }

  const safeDt = Math.min(0.1, Math.max(0, dtSeconds));
  const step = speedPxPerSec * safeDt;
  const safeMaxX = Math.max(bounds.minX, bounds.maxX);
  const safeMaxY = Math.max(bounds.minY, bounds.maxY);
  const spanX = safeMaxX - bounds.minX;
  const spanY = safeMaxY - bounds.minY;

  if (state.mode === 'h') {
    if (spanX <= 1) {
      return { ...state, x: clamped.x, y: clamped.y, axis: 'h' };
    }
    let nextX = clamped.x + state.dirH * step;
    let nextDirH = state.dirH;
    if (nextX >= safeMaxX) {
      nextX = safeMaxX;
      nextDirH = -1;
    } else if (nextX <= bounds.minX) {
      nextX = bounds.minX;
      nextDirH = 1;
    }
    return {
      ...state,
      x: nextX,
      y: clamped.y,
      axis: 'h',
      dirH: nextDirH,
    };
  }

  if (state.mode === 'v') {
    if (spanY <= 1) {
      return { ...state, x: clamped.x, y: clamped.y, axis: 'v' };
    }
    let nextY = clamped.y + state.dirV * step;
    let nextDirV = state.dirV;
    if (nextY >= safeMaxY) {
      nextY = safeMaxY;
      nextDirV = -1;
    } else if (nextY <= bounds.minY) {
      nextY = bounds.minY;
      nextDirV = 1;
    }
    return {
      ...state,
      x: clamped.x,
      y: nextY,
      axis: 'v',
      dirV: nextDirV,
    };
  }

  // Orthogonal 'vh' mode: travel strictly along one axis per frame (never diagonal)
  if (state.axis === 'h') {
    if (spanX <= 1) {
      return {
        ...state,
        x: clamped.x,
        y: clamped.y,
        axis: 'v',
        legDistance: 0,
        legTarget: Math.max(90, Math.min(200, spanY * 0.45)),
      };
    }

    let nextX = clamped.x + state.dirH * step;
    let nextDirH = state.dirH;
    let hitBoundary = false;

    if (nextX >= safeMaxX) {
      nextX = safeMaxX;
      nextDirH = -1;
      hitBoundary = true;
    } else if (nextX <= bounds.minX) {
      nextX = bounds.minX;
      nextDirH = 1;
      hitBoundary = true;
    }

    const moved = Math.abs(nextX - clamped.x);
    const nextLegDist = state.legDistance + moved;

    if ((hitBoundary || nextLegDist >= state.legTarget) && spanY > 1) {
      let nextDirV = state.dirV;
      if (clamped.y <= bounds.minY + 4) nextDirV = 1;
      else if (clamped.y >= safeMaxY - 4) nextDirV = -1;

      return {
        ...state,
        x: nextX,
        y: clamped.y,
        axis: 'v',
        dirH: nextDirH,
        dirV: nextDirV,
        legDistance: 0,
        legTarget: Math.max(90, Math.min(210, spanY * 0.45)),
      };
    }

    return {
      ...state,
      x: nextX,
      y: clamped.y,
      dirH: nextDirH,
      legDistance: nextLegDist,
    };
  }

  // Vertical leg inside 'vh' mode
  if (spanY <= 1) {
    return {
      ...state,
      x: clamped.x,
      y: clamped.y,
      axis: 'h',
      legDistance: 0,
      legTarget: Math.max(120, Math.min(260, spanX * 0.45)),
    };
  }

  let nextY = clamped.y + state.dirV * step;
  let nextDirV = state.dirV;
  let hitBoundary = false;

  if (nextY >= safeMaxY) {
    nextY = safeMaxY;
    nextDirV = -1;
    hitBoundary = true;
  } else if (nextY <= bounds.minY) {
    nextY = bounds.minY;
    nextDirV = 1;
    hitBoundary = true;
  }

  const moved = Math.abs(nextY - clamped.y);
  const nextLegDist = state.legDistance + moved;

  if ((hitBoundary || nextLegDist >= state.legTarget) && spanX > 1) {
    let nextDirH = state.dirH;
    if (clamped.x <= bounds.minX + 4) nextDirH = 1;
    else if (clamped.x >= safeMaxX - 4) nextDirH = -1;

    return {
      ...state,
      x: clamped.x,
      y: nextY,
      axis: 'h',
      dirH: nextDirH,
      dirV: nextDirV,
      legDistance: 0,
      legTarget: Math.max(120, Math.min(260, spanX * 0.45)),
    };
  }

  return {
    ...state,
    x: clamped.x,
    y: nextY,
    dirV: nextDirV,
    legDistance: nextLegDist,
  };
}
