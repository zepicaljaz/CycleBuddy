import { describe, expect, it } from 'vitest';
import { climbsInside, leftStartLine, passedMarkBackward, sameClimbLength } from './climbRecord';

const climb = (start: number, end: number, length = end - start) => ({ id: `${start}`, start, end, length });

describe('climbs on a stage', () => {
  const climbs = [climb(1000, 3000), climb(8000, 12000), climb(14000, 14100, 100)];

  it('keeps named climbs that sit inside the stage and drops a short rise', () => {
    expect(climbsInside(climbs, 500, 13000).map((item) => item.id)).toEqual(['1000', '8000']);
  });

  it('uses the same window when the stage is ridden back toward the start', () => {
    expect(climbsInside(climbs, 13000, 500).map((item) => item.id)).toEqual(['1000', '8000']);
  });
});

describe('backward segment crossings', () => {
  const length = 40000;

  it('fires once when the rider rides down through a mark', () => {
    expect(passedMarkBackward(1005, 990, 1000, length)).toBe(true);
    expect(passedMarkBackward(990, 980, 1000, length)).toBe(false);
  });

  it('fires when the rider starts on the mark and leaves it', () => {
    expect(passedMarkBackward(1000, 990, 1000, length)).toBe(true);
  });

  it('follows a wrap from the start of the loop onto the end', () => {
    expect(passedMarkBackward(10, length - 20, 5, length)).toBe(true);
    expect(passedMarkBackward(10, length - 20, length - 10, length)).toBe(true);
    expect(passedMarkBackward(10, length - 20, length - 40, length)).toBe(false);
  });

  it('ignores a normal step forward', () => {
    expect(passedMarkBackward(100, 110, 105, length)).toBe(false);
  });
});

describe('leaving a start line', () => {
  const length = 40000;

  it('counts a ride that sets off on the line, and one that rides across it', () => {
    expect(leftStartLine(1000, 1000.4, 1000, length)).toBe(true);
    expect(leftStartLine(998, 1001, 1000, length)).toBe(true);
    expect(leftStartLine(0, 0.4, 0, length)).toBe(true);
  });

  it('does not count standing on the line, or reaching it and stopping', () => {
    expect(leftStartLine(1000, 1000, 1000, length)).toBe(false);
    expect(leftStartLine(998, 1000, 1000, length)).toBe(false);
    expect(leftStartLine(1000.4, 1003, 1000, length)).toBe(false);
  });

  it('counts again on the next lap', () => {
    expect(leftStartLine(length - 1, length + 2, 0, length)).toBe(true);
    expect(leftStartLine(length + 999, length + 1002, 1000, length)).toBe(true);
  });
});

describe('best times over the same climb', () => {
  it('keeps a time over today’s distance and drops one from before the start line moved', () => {
    expect(sameClimbLength(13896, 13896)).toBe(true);
    expect(sameClimbLength(13890, 13896)).toBe(true);
    expect(sameClimbLength(14596, 13896)).toBe(false);
    expect(sameClimbLength(15232, 14922)).toBe(false);
  });

  it('keeps a time saved without a length', () => {
    expect(sameClimbLength(undefined, 13896)).toBe(true);
  });
});
