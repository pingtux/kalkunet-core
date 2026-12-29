import { describe, expect, it } from "vitest";
import { detectCsvDelimiter, parseCsv, parseCsvStream, type CsvRow } from "../src/index.js";

describe("detectCsvDelimiter", () => {
  it("counts separators outside quotes in the first logical record only", () => {
    expect(detectCsvDelimiter('"first,\r\n""name"",,";age;city\r\n1,2,3,4')).toBe(";");
    expect(detectCsvDelimiter("name, label\tage\tcity")).toBe("\t");
    expect(detectCsvDelimiter("only one column")).toBe(",");
    expect([...parseCsv("title\nLondon, UK", { delimiter: ";" })]).toEqual([{ title: "London, UK" }]);
  });
});

describe("parseCsv", () => {
  it("parses RFC 4180 section 2 examples with no header or terminal CRLF", () => {
    const text = '"aaa","b\r\nbb","ccc"\r\n"aaa","b""bb","ccc"';
    expect([...parseCsv(text, { header: false })]).toEqual([
      { column_1: "aaa", column_2: "b\r\nbb", column_3: "ccc" },
      { column_1: "aaa", column_2: 'b"bb', column_3: "ccc" },
    ]);
  });

  it.each([",", ";", "\t"] as const)("detects %j and handles every two-chunk split", (d) => {
    const text = '\uFEFFname' + d + 'notes\r\n"李"' + d + '"a,b;\t""hi""\r\nthere"\r\n';
    for (let i = 0; i <= text.length; i++) {
      const chunks = ["", text.slice(0, i), "", text.slice(i)];
      expect([...parseCsv(chunks)]).toEqual([{ name: "李", notes: 'a,b;\t"hi"\r\nthere' }]);
    }
  });

  it("respects an explicit delimiter and preserves spaces, empty fields and interior BOMs", () => {
    const text = 'a,b;c;d;e\n hello ;"";\uFEFFtext;\n';
    expect([...parseCsv(text, { delimiter: ";" })]).toEqual([
      { "a,b": " hello ", c: "", d: "\uFEFFtext", e: "" },
    ]);
  });

  it("keeps all duplicate columns, including a pre-existing suffix and blank keys", () => {
    const [row] = parseCsv("id,id,id_2,,id\r\n1,2,3,4,5");
    expect(row).toEqual({ id: "1", id_3: "2", id_2: "3", column_4: "4", id_4: "5" });
  });

  it("keeps ordinary object property names as data", () => {
    const [row] = parseCsv("__proto__,toString,constructor\n1,2,3");
    expect(Object.values(row)).toEqual(["1", "2", "3"]);
  });

  it("handles empty input and headers without inventing a final row", () => {
    for (const text of ["", "\uFEFF", "name", "a,b\r\n"]) expect([...parseCsv(text)]).toEqual([]);
    expect([...parseCsv('value\r\n\r\n""')]).toEqual([{ value: "" }, { value: "" }]);
  });

  it("yields each completed record before requesting the next chunk", () => {
    function* chunks() {
      yield "a,b\r";
      yield "\n1,2\r";
      throw new Error("read past first row");
    }
    const [row] = parseCsv(chunks());
    expect(row).toEqual({ a: "1", b: "2" });
  });

  it("rejects unsupported delimiters and undecoded input", () => {
    // @ts-expect-error Callers in JavaScript can pass a different delimiter.
    expect(() => [...parseCsv("a|b", { delimiter: "|" })]).toThrow(/delimiter/i);
    // @ts-expect-error Byte chunks need a streaming decoder before parsing.
    expect(() => [...parseCsv([new Uint8Array([97, 10, 98])])]).toThrow(/text/i);
  });

  it.each(['"unfinished', 'a"b', '"end"more'])("rejects malformed field %j", (field) => {
    expect(() => [...parseCsv("name\r\n" + field)]).toThrow(/record 2.*quote/i);
  });

  it.each(["1", "1,2,3"])("reports an unexpected field count for %j", (row) => {
    expect(() => [...parseCsv("a,b\n" + row)]).toThrow(/record 2.*expected 2/i);
  });
});

it("streams async text without losing quotes or split line breaks", async () => {
  async function* chunks() {
    yield* '\uFEFFkey\tvalue\r\nx\t"a""b\nc"\r\ny\tlast';
  }
  const rows: CsvRow[] = [];
  for await (const row of parseCsvStream(chunks())) rows.push(row);
  expect(rows).toEqual([{ key: "x", value: 'a"b\nc' }, { key: "y", value: "last" }]);
});
