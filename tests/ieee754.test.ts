import { describe, expect, it } from "vitest";
import { inspectIEEE754, type FloatPrecision } from "../src/index.js";

describe("inspectIEEE754", () => {
  // Boundary encodings from the single and double format tables in the
  // Oracle Numerical Computation Guide, chapter 2, IEEE Arithmetic.
  const vectors = [
    ["single", 0, "00000000", "zero", 2 ** -149],
    ["single", -0, "80000000", "zero", 2 ** -149],
    ["single", 2 ** -149, "00000001", "subnormal", 2 ** -149],
    ["single", 2 ** -126 - 2 ** -149, "007fffff", "subnormal", 2 ** -149],
    ["single", 2 ** -126, "00800000", "normal", 2 ** -149],
    ["single", -1.5, "bfc00000", "normal", 2 ** -23],
    ["single", (2 - 2 ** -23) * 2 ** 127, "7f7fffff", "normal", 2 ** 104],
    ["single", Infinity, "7f800000", "infinity", Infinity],
    ["double", 0, "0000000000000000", "zero", Number.MIN_VALUE],
    ["double", -0, "8000000000000000", "zero", Number.MIN_VALUE],
    ["double", Number.MIN_VALUE, "0000000000000001", "subnormal", Number.MIN_VALUE],
    ["double", 2 ** -1022 - Number.MIN_VALUE, "000fffffffffffff", "subnormal", Number.MIN_VALUE],
    ["double", 2 ** -1022, "0010000000000000", "normal", Number.MIN_VALUE],
    ["double", 1, "3ff0000000000000", "normal", Number.EPSILON],
    ["double", Number.MAX_VALUE, "7fefffffffffffff", "normal", 2 ** 971],
    ["double", -Infinity, "fff0000000000000", "infinity", Infinity],
  ] as const;

  for (const [precision, value, hex, classification, ulp] of vectors) {
    it(`decodes ${precision} 0x${hex}`, () => {
      const result = inspectIEEE754(value, precision);
      const { sign, exponentBits, mantissaBits } = result;
      expect(exponentBits).toHaveLength(precision === "single" ? 8 : 11);
      expect(mantissaBits).toHaveLength(precision === "single" ? 23 : 52);
      const bits = BigInt("0b" + sign + exponentBits + mantissaBits);
      expect(bits.toString(16).padStart(hex.length, "0")).toBe(hex);
      expect(result).toMatchObject({ classification, ulp });
    });
  }

  it("rounds to the selected precision before classifying", () => {
    expect(inspectIEEE754(1 + 2 ** -24, "single").value).toBe(1);
    expect(inspectIEEE754(1 + 2 ** -24).value).toBe(1 + 2 ** -24);
    expect(inspectIEEE754(Number.MAX_VALUE, "single").classification).toBe("infinity");
    expect(inspectIEEE754(-(2 ** -150), "single").value).toBe(-0);
  });

  it("reports the effective exponent and preserves leading zeros", () => {
    expect(inspectIEEE754(0.125)).toMatchObject({ exponent: -3, exponentBits: "01111111100" });
    expect(inspectIEEE754(2 ** -149, "single").exponent).toBe(-126);
    expect(inspectIEEE754(Number.MIN_VALUE).exponent).toBe(-1022);
    expect(inspectIEEE754(0).exponent).toBeNull();
  });

  it.each(["single", "double"] as const)("identifies %s NaN without assuming a payload", (precision) => {
    const result = inspectIEEE754(NaN, precision);
    expect(result.classification).toBe("nan");
    expect(result.exponentBits).toMatch(/^1+$/);
    expect(result.mantissaBits).toContain("1");
    expect(result.exponent).toBeNull();
    expect(result.ulp).toBeNaN();
  });

  it("rejects unknown precisions and non-number values from JavaScript", () => {
    expect(() => inspectIEEE754(1, "half" as FloatPrecision)).toThrow(/precision/i);
    expect(() => inspectIEEE754("1" as unknown as number)).toThrow(/number/i);
  });
});
