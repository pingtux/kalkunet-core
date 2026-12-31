export type FloatPrecision = "single" | "double";
export type FloatClassification = "zero" | "subnormal" | "normal" | "infinity" | "nan";

export interface IEEE754Info {
  precision: FloatPrecision;
  /** Value after rounding to the selected precision. */
  value: number;
  sign: 0 | 1;
  exponentBits: string;
  /** Stored fraction only, without the implicit leading bit. */
  mantissaBits: string;
  /** Effective base-2 exponent, or null for zero, infinities and NaN. */
  exponent: number | null;
  classification: FloatClassification;
  /** Spacing at this magnitude. Both infinities give Infinity and NaN gives NaN. */
  ulp: number;
}

/**
 * Inspect the IEEE 754 representation of a number in binary32 or binary64.
 * Bit strings are most significant bit first. The NaN payload is runtime-dependent.
 */
export function inspectIEEE754(value: number, precision: FloatPrecision = "double"): IEEE754Info {
  if (typeof value !== "number") throw new TypeError("Expected a number");
  if (precision !== "single" && precision !== "double") {
    throw new RangeError("Precision must be single or double");
  }

  const single = precision === "single";
  const width = single ? 32 : 64;
  const exponentWidth = single ? 8 : 11;
  const bias = single ? 127 : 1023;
  const view = new DataView(new ArrayBuffer(width / 8));
  if (single) view.setFloat32(0, value);
  else view.setFloat64(0, value);

  const raw = single ? view.getUint32(0) : view.getBigUint64(0);
  const bits = raw.toString(2).padStart(width, "0");
  const sign = bits[0] === "1" ? 1 : 0;
  const exponentBits = bits.slice(1, 1 + exponentWidth);
  const mantissaBits = bits.slice(1 + exponentWidth);
  const encoded = Number.parseInt(exponentBits, 2);
  const hasFraction = mantissaBits.includes("1");

  let classification: FloatClassification;
  if (encoded === 0) classification = hasFraction ? "subnormal" : "zero";
  else if (encoded === 2 ** exponentWidth - 1) classification = hasFraction ? "nan" : "infinity";
  else classification = "normal";

  // Subnormals and zero have the same spacing as the smallest normal.
  const scale = Math.max(1, encoded) - bias;
  const rounded = single ? view.getFloat32(0) : value;
  return {
    precision,
    value: rounded,
    sign,
    exponentBits,
    mantissaBits,
    exponent: classification === "normal" || classification === "subnormal" ? scale : null,
    classification,
    ulp: Number.isFinite(rounded) ? 2 ** (scale - mantissaBits.length) : Math.abs(rounded),
  };
}
