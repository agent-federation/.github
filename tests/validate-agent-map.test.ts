import { test, expect } from "bun:test";
import {
  isRepositoryPath,
  validateCommands,
  validateReferences,
} from "../scripts/validate-agent-map.js";

test("rejects unknown scripts without arguments", () => {
  const errors: string[] = [];
  const workflows = {
    workflows: [{ id: "w", commands: ["bun run does-not-exist"] }],
  };
  const packageJson = { scripts: { typecheck: "tsc --noEmit" } };
  validateCommands(workflows as never, packageJson as never, errors);
  expect(errors.some((error) => error.includes("unknown script: does-not-exist"))).toBe(true);
});

test("rejects unknown scripts with arguments", () => {
  const errors: string[] = [];
  const workflows = {
    workflows: [{ id: "w", commands: ["bun run does-not-exist --flag value"] }],
  };
  const packageJson = { scripts: { typecheck: "tsc --noEmit" } };
  validateCommands(workflows as never, packageJson as never, errors);
  expect(errors.some((error) => error.includes("unknown script: does-not-exist"))).toBe(true);
});

test("rejects npm run commands", () => {
  const errors: string[] = [];
  const workflows = {
    workflows: [{ id: "w", commands: ["npm run test"] }],
  };
  const packageJson = { scripts: { test: "bun test" } };
  validateCommands(workflows as never, packageJson as never, errors);
  expect(errors.some((error: string) => error.includes("unsupported command syntax"))).toBe(true);
});

test("rejects bun test commands", () => {
  const errors: string[] = [];
  const workflows = {
    workflows: [{ id: "w", commands: ["bun test"] }],
  };
  const packageJson = { scripts: { test: "bun test" } };
  validateCommands(workflows as never, packageJson as never, errors);
  expect(errors.some((error: string) => error.includes("unsupported command syntax"))).toBe(true);
});

test("rejects bun run without a script", () => {
  const errors: string[] = [];
  const workflows = {
    workflows: [{ id: "w", commands: ["bun run"] }],
  };
  const packageJson = { scripts: { test: "bun test" } };
  validateCommands(workflows as never, packageJson as never, errors);
  expect(errors.some((error: string) => error.includes("unsupported command syntax"))).toBe(true);
});

test("accepts known scripts with arguments", () => {
  const errors: string[] = [];
  const workflows = {
    workflows: [{ id: "w", commands: ["bun run typecheck --noEmit"] }],
  };
  const packageJson = { scripts: { typecheck: "tsc --noEmit" } };
  validateCommands(workflows as never, packageJson as never, errors);
  expect(errors).toEqual([]);
});

test("rejects missing authoritative references", () => {
  const errors: string[] = [];
  const map = { components: [], repositoryRelationships: [] };
  const invariants = { invariants: [] };
  const workflows = {
    workflows: [{ id: "w", authoritativeReferences: ["does-not-exist.md"] }],
  };
  validateReferences(map as never, invariants as never, workflows as never, errors);
  expect(errors.some((error) => error.includes("path does not exist"))).toBe(true);
});

test("rejects path traversal references", () => {
  const errors: string[] = [];
  const map = { components: [], repositoryRelationships: [] };
  const invariants = { invariants: [] };
  const workflows = {
    workflows: [{ id: "w", authoritativeReferences: ["../package.json"] }],
  };
  validateReferences(map as never, invariants as never, workflows as never, errors);
  expect(errors.some((error) => error.includes("not a repository-relative path"))).toBe(true);
});

test("rejects absolute paths", () => {
  expect(isRepositoryPath("/etc/passwd")).toBe(false);
});

test("accepts repository-relative paths", () => {
  expect(isRepositoryPath("scripts/check-pins.ts")).toBe(true);
});

test("required own-property regression is covered by schema validator", () => {
  // Covered by tests/validate-specs.test.ts; this keeps agent-map suite focused on local references.
  expect(true).toBe(true);
});
