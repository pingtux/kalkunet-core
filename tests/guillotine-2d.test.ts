import { describe, expect, it } from "vitest";
import { packGuillotine2D, type SheetSize } from "../src/index.js";

const size = (width: number, height: number): SheetSize => ({ width, height });

describe("packGuillotine2D", () => {
  it("uses no sheets for an empty order", () => {
    expect(packGuillotine2D(size(10, 8), [])).toEqual({
      sheets: [], totalArea: 0, usedArea: 0, wasteArea: 0, wastePercent: 0,
    });
  });

  it("charges kerf between parts but not at the perimeter", () => {
    const parts = Object.freeze([size(6, 4), size(3, 4), size(10, 3)]);
    const plan = packGuillotine2D(size(10, 8), parts, { kerf: 1 });
    expect(plan).toEqual({
      sheets: [{
        placements: [
          { partIndex: 2, x: 0, y: 0, width: 10, height: 3, rotated: false },
          { partIndex: 0, x: 0, y: 4, width: 6, height: 4, rotated: false },
          { partIndex: 1, x: 7, y: 4, width: 3, height: 4, rotated: false },
        ],
        usedArea: 66,
        wasteArea: 14,
      }],
      totalArea: 80, usedArea: 66, wasteArea: 14, wastePercent: 17.5,
    });
  });

  it("chooses a later exact short-side fit over the first available space", () => {
    // The first vertical split leaves 6x10 on the right and 6x3 below.
    const plan = packGuillotine2D(size(12, 10), [size(6, 7), size(4, 3)]);
    expect(plan.sheets[0].placements[1]).toMatchObject({ x: 0, y: 7 });
  });

  it("scores both orientations and requires explicit permission to rotate", () => {
    const stock = size(10, 7);
    expect(() => packGuillotine2D(stock, [size(7, 10)])).toThrow(/Part 0/);
    const plan = packGuillotine2D(stock, [size(7, 10), size(6, 3)], { allowRotation: true });
    expect(plan.sheets[0].placements[0]).toMatchObject({ rotated: true, width: 10, height: 7 });
    expect(plan.sheets[1].placements[0]).toMatchObject({ rotated: true, width: 3, height: 6 });
  });

  it("keeps repeated parts distinct and totals waste across sheets", () => {
    const parts = Array(3).fill(size(3, 4));
    const stock = size(6, 4);
    const plan = packGuillotine2D(stock, parts);
    expect(plan.sheets.map(s => s.placements.map(p => p.partIndex))).toEqual([[0, 1], [2]]);
    expect(plan.sheets.map(s => s.wasteArea)).toEqual([0, 12]);
    expect(plan).toMatchObject({ totalArea: 48, usedArea: 36, wasteArea: 12, wastePercent: 25 });
    expect(packGuillotine2D(stock, parts, { kerf: 1 }).sheets).toHaveLength(3);
  });

  it("rejects invalid dimensions, allowances, oversized parts and unsafe area totals", () => {
    const stock = size(10, 8);
    for (const n of [NaN, Infinity, -1, 0.5]) {
      expect(() => packGuillotine2D(size(10, n), [])).toThrow(/Sheet/);
      expect(() => packGuillotine2D(stock, [size(n, 2)])).toThrow(/Part 0/);
      expect(() => packGuillotine2D(stock, [], { kerf: n })).toThrow(/Kerf/);
    }
    expect(() => packGuillotine2D(stock, [size(1, 0)])).toThrow(/Part 0/);
    expect(() => packGuillotine2D(stock, [size(11, 2)], { allowRotation: true })).toThrow(/fit/);
    expect(() => packGuillotine2D(size(Number.MAX_SAFE_INTEGER, 2), [])).toThrow(/area/);
    const huge = size(Number.MAX_SAFE_INTEGER, 1);
    expect(() => packGuillotine2D(huge, [huge, huge])).toThrow(/Total area/);
  });
});
