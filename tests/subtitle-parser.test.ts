import { describe, expect, it } from "vitest";
import { auditSubtitleCps, parseSubtitles, shiftSubtitles, stripSubtitleTags } from "../src/index.js";

describe("parseSubtitles", () => {
  it("preserves SRT IDs, multiline text and elapsed hours past midnight", () => {
    const srt = "\uFEFF0\r\n25:00:00,013 --> 25:00:02,300\r\n<i>First</i>\r\nSecond\r\n";
    expect(parseSubtitles(srt)).toEqual([
      { id: "0", startMs: 90000013, endMs: 90002300, text: "First\nSecond" },
    ]);
  });

  it("handles WebVTT metadata, optional hours, cue settings and inline timestamps", () => {
    const vtt = [
      "WEBVTT Example", "Language: en", "", "NOTE context", "details", "",
      "STYLE", "::cue { color: lime }", "", "REGION", "id:top", "",
      "intro", "00:01.250\t-->\t00:03.000 align:start", "<v Jane>A <00:02.000><c.green>B</c>",
      "", "00:03.000 --> 00:04.000", "Last cue",
    ];
    expect(parseSubtitles(vtt.join("\n"))).toEqual([
      { id: "intro", startMs: 1250, endMs: 3000, text: "A B" },
      { startMs: 3000, endMs: 4000, text: "Last cue" },
    ]);
  });

  it("decodes entities only once, keeps comparisons and converts explicit breaks", () => {
    expect(stripSubtitleTags("2 < 5<br/>A &amp; B &lt;b&gt; &amp;lt;"))
      .toBe("2 < 5\nA & B <b> &lt;");
  });

  it("accepts an empty track", () => {
    expect(parseSubtitles("WEBVTT\n\n")).toEqual([]);
    expect(parseSubtitles("")).toEqual([]);
  });

  it.each([
    "1", "00:00.000 --> 00:00.000\nA", "00:12.000 --> 00:02.000\nA",
    "00:60.000 --> 02:00.000\nA", "00:01.0 --> 00:02.000\nText",
    "00:01.000 --> 00:02.000\n<b></b>", "WEBVTT\n00:01.000 --> 00:02.000\nA",
    "00:01.000 --> 00:02.000\nA\n00:02.000 --> 00:03.000\nB",
    "00:01.000 --> 99999999999:00:00.000\nA",
  ])("rejects invalid input %s", input => {
    expect(() => parseSubtitles(input)).toThrow();
  });
});

describe("shiftSubtitles", () => {
  const cue = { id: "1", startMs: 1000, endMs: 2000, text: "One" };

  it("shifts a copy in either direction and clips only at zero", () => {
    const input = Object.freeze([Object.freeze(cue)]);
    expect(shiftSubtitles(input, 250)).toEqual([{ ...cue, startMs: 1250, endMs: 2250 }]);
    expect(shiftSubtitles(input, -1500)).toEqual([{ ...cue, startMs: 0, endMs: 500 }]);
    expect(shiftSubtitles(input, -2000)).toEqual([]);
    expect(shiftSubtitles(input, 0)[0]).not.toBe(cue);
  });

  it.each([1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER])("rejects unsafe shift %s", offset => {
    expect(() => shiftSubtitles([cue], offset)).toThrow();
  });
});

describe("auditSubtitleCps", () => {
  const cue = { startMs: 0, endMs: 500, text: "بَ\n👩‍👧\u200f" };

  it("counts grapheme clusters, excluding line breaks and direction marks", () => {
    expect(auditSubtitleCps([cue], 4)).toEqual([
      { index: 0, characters: 2, cps: 4, exceedsLimit: false },
    ]);
    expect(auditSubtitleCps([{ ...cue, text: "a b" }], 5)[0].exceedsLimit).toBe(true);
  });

  it("rejects invalid durations and thresholds", () => {
    expect(() => auditSubtitleCps([{ ...cue, endMs: 0 }])).toThrow();
    expect(() => auditSubtitleCps([{ ...cue, startMs: -1 }])).toThrow();
    for (const limit of [NaN, Infinity, 0, -1]) {
      expect(() => auditSubtitleCps([cue], limit)).toThrow();
    }
  });
});
