import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect } from "bun:test";
import { validateJsonSchema, validateSchemaDocument } from "../scripts/validate-specs.js";

const root = resolve(import.meta.dir, "..");

test("published schema document is valid", () => {
  const schema = JSON.parse(
    readFileSync(resolve(root, "specs/well-known-agent-federation.schema.json"), "utf8"),
  );
  expect(validateSchemaDocument(schema)).toEqual([]);
});

test("rejects unsupported schema keywords", () => {
  const errors = validateSchemaDocument({ type: "object", allOf: [] });
  expect(
    errors.some((error: string) => error.includes("unsupported JSON Schema keyword allOf")),
  ).toBe(true);
});

test("rejects malformed required declarations", () => {
  expect(
    validateSchemaDocument({ type: "object", required: "name" }).some((error: string) =>
      error.includes("required must be an array"),
    ),
  ).toBe(true);
  expect(
    validateSchemaDocument({ type: "object", required: ["name", "name"] }).some((error: string) =>
      error.includes("duplicates"),
    ),
  ).toBe(true);
});

test("rejects malformed properties declarations", () => {
  const errors = validateSchemaDocument({ type: "object", properties: [] });
  expect(errors.some((error: string) => error.includes("properties must be an object"))).toBe(true);
});

test("rejects invalid type declarations", () => {
  expect(
    validateSchemaDocument({ type: 42 }).some((error: string) =>
      error.includes("type must be a string"),
    ),
  ).toBe(true);
  expect(
    validateSchemaDocument({ type: "foo" }).some((error: string) =>
      error.includes("invalid type foo"),
    ),
  ).toBe(true);
});

test("rejects malformed additionalProperties declarations", () => {
  const errors = validateSchemaDocument({ type: "object", additionalProperties: "no" });
  expect(
    errors.some((error: string) =>
      error.includes("additionalProperties must be a boolean or schema"),
    ),
  ).toBe(true);
});

test("rejects invalid patterns", () => {
  const errors = validateSchemaDocument({ type: "string", pattern: "[" });
  expect(errors.some((error: string) => error.includes("valid regular expression"))).toBe(true);
});

test("rejects unsupported formats", () => {
  const errors = validateSchemaDocument({ type: "string", format: "email" });
  expect(errors.some((error: string) => error.includes("unsupported format email"))).toBe(true);
});

test("rejects tuple-style items", () => {
  const errors = validateSchemaDocument({ type: "array", items: [{}] });
  expect(errors.some((error: string) => error.includes("tuple items are not supported"))).toBe(
    true,
  );
});

test("published example validates against schema", () => {
  const schema = JSON.parse(
    readFileSync(resolve(root, "specs/well-known-agent-federation.schema.json"), "utf8"),
  );
  const example = JSON.parse(
    readFileSync(resolve(root, "specs/examples/gateway.agent-federation.json"), "utf8"),
  );
  expect(validateJsonSchema(schema, example)).toEqual([]);
});

test("rejects invalid manifest fields", () => {
  const schema = JSON.parse(
    readFileSync(resolve(root, "specs/well-known-agent-federation.schema.json"), "utf8"),
  );
  const example = JSON.parse(
    readFileSync(resolve(root, "specs/examples/gateway.agent-federation.json"), "utf8"),
  );

  const missing = structuredClone(example);
  delete missing.federation;
  expect(
    validateJsonSchema(schema, missing).some((error: string) =>
      error.includes("missing required property federation"),
    ),
  ).toBe(true);

  const wrongConst = structuredClone(example);
  wrongConst.federation = "other";
  expect(
    validateJsonSchema(schema, wrongConst).some((error: string) =>
      error.includes("expected constant"),
    ),
  ).toBe(true);

  const badUri = structuredClone(example);
  badUri.node.origin = "ftp://example.com";
  expect(
    validateJsonSchema(schema, badUri).some((error: string) => error.includes("valid HTTP(S) URL")),
  ).toBe(true);

  const extra = structuredClone(example);
  extra.unexpected = true;
  expect(
    validateJsonSchema(schema, extra).some((error: string) =>
      error.includes("additional property unexpected"),
    ),
  ).toBe(true);
});

test("implements structural equality for const and enum", () => {
  const schema = {
    type: "object",
    properties: {
      value: { const: { a: [1, 2] } },
      choice: { enum: [{ x: 1 }, { x: 2 }] },
    },
    required: ["value", "choice"],
  };

  expect(validateJsonSchema(schema, { value: { a: [1, 2] }, choice: { x: 2 } })).toEqual([]);
  expect(
    validateJsonSchema(schema, { value: { a: [2, 1] }, choice: { x: 3 } }).length,
  ).toBeGreaterThan(0);
});

test("additionalProperties schemas apply without a properties declaration", () => {
  const schema = {
    type: "object",
    additionalProperties: { type: "string", pattern: "^[a-z]+$" },
  };
  expect(validateJsonSchema(schema, { alpha: "ok", beta: "alsook" })).toEqual([]);
  expect(
    validateJsonSchema(schema, { alpha: "NOT-LOWER" }).some((error: string) =>
      error.includes("$.alpha: does not match pattern"),
    ),
  ).toBe(true);
  const closed = { type: "object", additionalProperties: false };
  expect(
    validateJsonSchema(closed, { extra: 1 }).some((error: string) =>
      error.includes("additional property extra is not allowed"),
    ),
  ).toBe(true);
});

test("required checks own properties only", () => {
  const schema = { type: "object", required: ["toString"] };
  expect(
    validateJsonSchema(schema, {}).some((error: string) =>
      error.includes("missing required property toString"),
    ),
  ).toBe(true);
});

test("rejects non-HTTP URI values", () => {
  const schema = { type: "string", format: "uri" };
  expect(
    validateJsonSchema(schema, "file:///tmp/test").some((error: string) =>
      error.includes("valid HTTP(S) URL"),
    ),
  ).toBe(true);
  expect(validateJsonSchema(schema, "https://example.com")).toEqual([]);
});

test("schema document validation recurses into if/then/else", () => {
  expect(
    validateSchemaDocument({ if: { anyOf: [] } }).some((error: string) =>
      error.includes("unsupported JSON Schema keyword anyOf"),
    ),
  ).toBe(true);
  // biome-ignore lint/suspicious/noThenProperty: JSON Schema keyword under test
  const malformedThen = { then: "not a schema" };
  expect(
    validateSchemaDocument(malformedThen).some((error: string) =>
      error.includes("then must be a schema object"),
    ),
  ).toBe(true);
});

test("supports conditional if/then/else", () => {
  const schema = {
    type: "object",
    if: { properties: { kind: { const: "a" } }, required: ["kind"] },
    // biome-ignore lint/suspicious/noThenProperty: JSON Schema keyword under test
    then: { required: ["x"] },
    else: { required: ["y"] },
  };
  expect(validateJsonSchema(schema, { kind: "a", x: 1 })).toEqual([]);
  expect(
    validateJsonSchema(schema, { kind: "a" }).some((error: string) =>
      error.includes("missing required property x"),
    ),
  ).toBe(true);
  expect(validateJsonSchema(schema, { kind: "b", y: 1 })).toEqual([]);
  expect(
    validateJsonSchema(schema, { kind: "b" }).some((error: string) =>
      error.includes("missing required property y"),
    ),
  ).toBe(true);
});

test("supports maxLength, maxItems, minimum, maximum and uniqueItems", () => {
  const schema = {
    type: "object",
    properties: {
      name: { type: "string", maxLength: 3 },
      items: { type: "array", maxItems: 2, uniqueItems: true },
      count: { type: "integer", minimum: 0, maximum: 10 },
    },
  };
  expect(validateJsonSchema(schema, { name: "abc", items: [1, 2], count: 10 })).toEqual([]);
  expect(
    validateJsonSchema(schema, { name: "abcd" }).some((error: string) =>
      error.includes("longer than maxLength 3"),
    ),
  ).toBe(true);
  expect(
    validateJsonSchema(schema, { items: [1, 2, 3] }).some((error: string) =>
      error.includes("more than 2 items"),
    ),
  ).toBe(true);
  expect(
    validateJsonSchema(schema, { items: [1, 1] }).some((error: string) =>
      error.includes("not unique"),
    ),
  ).toBe(true);
  expect(
    validateJsonSchema(schema, { count: -1 }).some((error: string) =>
      error.includes("less than minimum 0"),
    ),
  ).toBe(true);
  expect(
    validateJsonSchema(schema, { count: 11 }).some((error: string) =>
      error.includes("greater than maximum 10"),
    ),
  ).toBe(true);
});

test("string length bounds count Unicode code points", () => {
  const schema = {
    type: "object",
    properties: {
      one: { type: "string", minLength: 1, maxLength: 1 },
    },
  };
  expect(validateJsonSchema(schema, { one: "😀" })).toEqual([]);
  expect(
    validateJsonSchema(schema, { one: "😀😀" }).some((error: string) =>
      error.includes("longer than maxLength 1"),
    ),
  ).toBe(true);
  expect(
    validateJsonSchema(schema, { one: "" }).some((error: string) =>
      error.includes("shorter than minLength 1"),
    ),
  ).toBe(true);
});

test("rejects malformed numeric and array bounds in schema documents", () => {
  expect(
    validateSchemaDocument({ maxLength: -1 }).some((error: string) => error.includes("maxLength")),
  ).toBe(true);
  expect(
    validateSchemaDocument({ minimum: "0" }).some((error: string) => error.includes("minimum")),
  ).toBe(true);
  expect(
    validateSchemaDocument({ maximum: null }).some((error: string) => error.includes("maximum")),
  ).toBe(true);
  expect(
    validateSchemaDocument({ maxItems: 1.5 }).some((error: string) => error.includes("maxItems")),
  ).toBe(true);
  expect(
    validateSchemaDocument({ uniqueItems: "yes" }).some((error: string) =>
      error.includes("uniqueItems"),
    ),
  ).toBe(true);
});
