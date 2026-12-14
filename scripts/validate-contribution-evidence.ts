#!/usr/bin/env bun
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  matchesScopePath,
  validateRepositoryPath,
  validateTaskSemantics,
} from "./validate-agent-tasks.js";
import { validateJsonSchema } from "./validate-specs.js";

const ROOT = resolve(import.meta.dir, "..");
const FORMAT = "agent-federation-contribution-evidence";
const FORMAT_VERSION = "0.1.0";

export const DOCUMENT_FILES = {
  task: "task.json",
  changes: "changes.json",
  tests: "tests.json",
  "invariant-checks": "invariant-checks.json",
  provenance: "provenance.json",
  limitations: "limitations.json",
} as const;

export type DocumentName = keyof typeof DOCUMENT_FILES;

const DOCUMENT_NAMES = Object.keys(DOCUMENT_FILES) as DocumentName[];

const SCHEMA_PATHS: Record<DocumentName, string> = {
  task: ".agent/contribution/schemas/task.schema.json",
  changes: ".agent/contribution/schemas/changes.schema.json",
  tests: ".agent/contribution/schemas/tests.schema.json",
  "invariant-checks": ".agent/contribution/schemas/invariant-checks.schema.json",
  provenance: ".agent/contribution/schemas/provenance.schema.json",
  limitations: ".agent/contribution/schemas/limitations.schema.json",
};

const TASK_SCHEMA_PATH = ".agent/tasks/task.schema.json";
const INVARIANTS_PATH = ".agent/invariants.json";

const TEST_STATUSES = ["passed", "failed", "skipped", "not-run"] as const;
const ASSURANCE_LABELS = ["self-reported", "host-recorded", "authenticated"] as const;

const FORBIDDEN_KEYS = new Set([
  "approval",
  "approved",
  "approvedby",
  "approvalstatus",
  "authorization",
  "attestation",
  "attestations",
  "attestor",
  "assessorattestation",
  "certificate",
  "certification",
  "certified",
  "correct",
  "correctness",
  "endorsed",
  "endorsement",
  "mergeapproval",
  "mergeapproved",
  "mergeauthorization",
  "mergeauthorized",
  "signoff",
  "signedoff",
  "trust",
  "trusted",
  "trustlevel",
  "trustscore",
  "trustverdict",
  "verdict",
  "verdicts",
]);

export interface ContributionContext {
  schemas: Record<DocumentName, unknown>;
  taskSchema: unknown;
  invariantIds: Set<string>;
}

interface TaskState {
  contract?: Record<string, unknown>;
  contractValid: boolean;
  contractErrors: string[];
}

interface ChangesState {
  scopePaths: Set<string>;
  deviationPaths: Set<string>;
}

interface TestsState {
  resultIds: Set<string>;
  skippedIds: Set<string>;
  notRunIds: Set<string>;
  failedIds: Set<string>;
  coveredCriterionIds: Set<string>;
}

interface InvariantState {
  statuses: Map<string, string>;
}

interface PackageState {
  task: TaskState;
  changes?: ChangesState;
  tests?: TestsState;
  invariants?: InvariantState;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(isString) : [];
}

function sortedUnique(values: string[]): string[] {
  return [...new Set(values)].sort();
}

export function sha256Digest(source: string): string {
  return `sha256:${createHash("sha256").update(source, "utf8").digest("hex")}`;
}

function compareCodePoints(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const delta = (left[index]?.codePointAt(0) ?? 0) - (right[index]?.codePointAt(0) ?? 0);
    if (delta !== 0) return delta;
  }
  return left.length - right.length;
}

function serializeCanonical(value: unknown, depth: number): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const indent = "  ".repeat(depth);
    const childIndent = "  ".repeat(depth + 1);
    const items = value.map((item) => `${childIndent}${serializeCanonical(item, depth + 1)}`);
    return `[\n${items.join(",\n")}\n${indent}]`;
  }
  if (isObject(value)) {
    const keys = Object.keys(value).sort(compareCodePoints);
    if (keys.length === 0) return "{}";
    const indent = "  ".repeat(depth);
    const childIndent = "  ".repeat(depth + 1);
    const members = keys.map(
      (key) => `${childIndent}${JSON.stringify(key)}: ${serializeCanonical(value[key], depth + 1)}`,
    );
    return `{\n${members.join(",\n")}\n${indent}}`;
  }
  const serialized = JSON.stringify(value);
  if (serialized === undefined) throw new Error("canonicalJson: unsupported JSON value");
  return serialized;
}

/**
 * Canonical JSON serialization for Contribution Evidence Package documents:
 * object members sorted by Unicode code point, two-space indentation, LF line
 * endings, and exactly one trailing LF. Object members are emitted directly in
 * sorted order rather than through JavaScript object enumeration, which would
 * reorder integer-like keys. Identical input data produces byte-identical
 * output.
 */
export function canonicalJson(value: unknown): string {
  return `${serializeCanonical(value, 0)}\n`;
}

function hasControlCharacter(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint <= 0x1f || codePoint === 0x7f) return true;
  }
  return false;
}

function hasWhitespaceOrControlCharacter(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint <= 0x20 || codePoint === 0x7f) return true;
  }
  return false;
}

export function hasUnpairedSurrogate(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

export function validateContributionPath(value: string): string | undefined {
  const basic = validateRepositoryPath(value);
  if (basic) return basic;
  if (value.endsWith("/")) return "path must not end with /";
  if (hasUnpairedSurrogate(value)) return "path must be well-formed Unicode";
  if (hasControlCharacter(value)) return "path must not contain control characters";
  if (value.normalize("NFC") !== value) return "path must be Unicode NFC";
  if (/%(?:2e|2f|5c)/i.test(value))
    return "path must not contain percent-encoded dot, slash, or backslash";
  return undefined;
}

export function validateEvidenceReference(value: string): string | undefined {
  if (typeof value !== "string" || value.length === 0)
    return "evidence reference must be a non-empty string";
  if (value.startsWith("repo:")) {
    const path = value.slice("repo:".length);
    if (!path) return "repo: reference must include a path";
    const error = validateContributionPath(path);
    return error ? `repo reference path is invalid: ${error}` : undefined;
  }
  if (value.startsWith("package:")) {
    const path = value.slice("package:".length);
    if (!path) return "package: reference must include a path";
    const error = validateContributionPath(path);
    return error ? `package reference path is invalid: ${error}` : undefined;
  }
  if (value.startsWith("https://")) {
    if (value !== value.trim())
      return "external evidence reference must not have surrounding whitespace";
    if (hasWhitespaceOrControlCharacter(value))
      return "external evidence reference must not contain whitespace or control characters";
    if (value.includes("\\")) return "external evidence reference must not contain backslashes";
    try {
      const url = new URL(value);
      if (url.protocol !== "https:") return "external evidence reference must use https:";
      if (!url.hostname) return "external evidence reference must have a host";
      if (url.username !== "" || url.password !== "")
        return "external evidence reference must not contain userinfo (username or password)";
      return undefined;
    } catch {
      return "external evidence reference must be a valid HTTPS URI";
    }
  }
  const scheme = value.match(/^([A-Za-z][A-Za-z0-9+.-]*):/);
  if (scheme)
    return `unsupported evidence reference scheme ${scheme[1]}:; use repo:, package:, or https://`;
  return "ambiguous evidence reference; use repo:<path>, package:<path>, or https://<uri>";
}

function validateEvidenceArray(value: unknown, label: string, errors: string[]): void {
  if (!Array.isArray(value)) return;
  value.forEach((reference, index) => {
    if (typeof reference !== "string") return;
    const error = validateEvidenceReference(reference);
    if (error) errors.push(`${label}[${index}]: ${error}: ${JSON.stringify(reference)}`);
  });
}

/**
 * Detects duplicate object member names in syntactically valid JSON text.
 * Duplicate names make the decoded value dependent on parser behaviour, which
 * would break deterministic representation.
 */
export function findDuplicateJsonKey(text: string): string | undefined {
  interface Frame {
    type: "object" | "array";
    keys: Set<string>;
    expectKey: boolean;
  }
  const stack: Frame[] = [];
  let index = 0;
  while (index < text.length) {
    const character = text[index];
    if (character === '"') {
      const start = index;
      index += 1;
      while (index < text.length) {
        if (text[index] === "\\") index += 2;
        else if (text[index] === '"') {
          index += 1;
          break;
        } else index += 1;
      }
      const frame = stack[stack.length - 1];
      if (frame?.type === "object" && frame.expectKey) {
        const key = JSON.parse(text.slice(start, index)) as string;
        if (frame.keys.has(key)) return `duplicate object member name ${JSON.stringify(key)}`;
        frame.keys.add(key);
        frame.expectKey = false;
      }
      continue;
    }
    if (character === "{") {
      stack.push({ type: "object", keys: new Set(), expectKey: true });
      index += 1;
      continue;
    }
    if (character === "[") {
      stack.push({ type: "array", keys: new Set(), expectKey: false });
      index += 1;
      continue;
    }
    if (character === "}" || character === "]") {
      stack.pop();
      index += 1;
      continue;
    }
    if (character === ",") {
      const frame = stack[stack.length - 1];
      if (frame?.type === "object") frame.expectKey = true;
      index += 1;
      continue;
    }
    index += 1;
  }
  return undefined;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return lengths[month - 1] ?? 0;
}

function daysFromCivil(year: number, month: number, day: number): number {
  const adjustedYear = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(adjustedYear / 400);
  const yearOfEra = adjustedYear - era * 400;
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

function civilFromDays(days: number): { year: number; month: number; day: number } {
  const shifted = days + 719468;
  const era = Math.floor(shifted / 146097);
  const dayOfEra = shifted - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36524) -
      Math.floor(dayOfEra / 146096)) /
      365,
  );
  const year = yearOfEra + era * 400;
  const dayOfYear =
    dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthPart = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * monthPart + 2) / 5) + 1;
  const month = monthPart + (monthPart < 10 ? 3 : -9);
  return { year: year + (month <= 2 ? 1 : 0), month, day };
}

/**
 * UTC dates whose final minute contains an announced positive leap second.
 *
 * Source: IERS Bulletin C announcements, as mirrored by IANA tzdata
 * `leap-seconds.list` (27 entries, last announced leap second 2016-12-31).
 * This table is deliberately finite: a future announcement requires an
 * explicit update here and corresponding tests. The validator does not
 * predict, derive, or independently attest astronomical time.
 */
export const ANNOUNCED_LEAP_SECOND_UTC_DATES = [
  "1972-06-30",
  "1972-12-31",
  "1973-12-31",
  "1974-12-31",
  "1975-12-31",
  "1976-12-31",
  "1977-12-31",
  "1978-12-31",
  "1979-12-31",
  "1981-06-30",
  "1982-06-30",
  "1983-06-30",
  "1985-06-30",
  "1987-12-31",
  "1989-12-31",
  "1990-12-31",
  "1992-06-30",
  "1993-06-30",
  "1994-06-30",
  "1995-12-31",
  "1997-06-30",
  "1998-12-31",
  "2005-12-31",
  "2008-12-31",
  "2012-06-30",
  "2015-06-30",
  "2016-12-31",
] as const;

const ANNOUNCED_LEAP_SECOND_DATE_SET = new Set<string>(ANNOUNCED_LEAP_SECOND_UTC_DATES);

function formatUtcDate(date: { year: number; month: number; day: number }): string {
  return `${String(date.year).padStart(4, "0")}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

/**
 * Order-preserving representation of an RFC 3339 timestamp.
 *
 * `referenceSecond` is the POSIX second at which the represented second
 * begins. For a leap second it is the second of the preceding UTC 23:59:59,
 * with `leapPhase` 1; for an ordinary second `leapPhase` is 0. `fraction` is a
 * normalized decimal digit string (trailing zeroes removed, empty for zero) so
 * arbitrary fractional precision is preserved exactly. This keeps
 * 23:59:59 < 23:59:60 < the following midnight without an epsilon.
 */
export interface Rfc3339Timestamp {
  referenceSecond: number;
  leapPhase: 0 | 1;
  fraction: string;
}

function normalizeFraction(digits: string): string {
  return digits.replace(/0+$/, "");
}

function compareFractions(a: string, b: string): number {
  const length = Math.max(a.length, b.length);
  const left = a.padEnd(length, "0");
  const right = b.padEnd(length, "0");
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/** Total order over parsed RFC 3339 timestamps, including leap seconds. */
export function compareRfc3339Timestamps(a: Rfc3339Timestamp, b: Rfc3339Timestamp): number {
  if (a.referenceSecond !== b.referenceSecond) return a.referenceSecond - b.referenceSecond;
  if (a.leapPhase !== b.leapPhase) return a.leapPhase - b.leapPhase;
  return compareFractions(a.fraction, b.fraction);
}

/**
 * Parses a strict RFC 3339 timestamp without Date.parse normalization.
 * Returns an order-preserving representation, or undefined when any calendar,
 * clock, or offset component is invalid. Leap seconds (:60) are accepted only
 * at 23:59 UTC on the last day of a UTC month, evaluated after applying the
 * offset rather than against the local calendar fields.
 */
export function parseRfc3339Timestamp(value: string): Rfc3339Timestamp | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.exec(
    value,
  );
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const fraction = match[7] ? normalizeFraction(match[7].slice(1)) : "";
  const offset = match[8]!;

  if (month < 1 || month > 12) return undefined;
  if (day < 1 || day > daysInMonth(year, month)) return undefined;
  if (hour > 23 || minute > 59 || second > 60) return undefined;

  let offsetMinutes = 0;
  if (offset !== "Z") {
    const sign = offset[0] === "-" ? -1 : 1;
    const offsetHours = Number(offset.slice(1, 3));
    const offsetMinutePart = Number(offset.slice(4, 6));
    if (offsetHours > 23 || offsetMinutePart > 59) return undefined;
    offsetMinutes = sign * (offsetHours * 60 + offsetMinutePart);
  }

  const days = daysFromCivil(year, month, day);
  if (second === 60) {
    const precedingUtcSeconds = days * 86400 + hour * 3600 + minute * 60 + 59 - offsetMinutes * 60;
    const utcDay = Math.floor(precedingUtcSeconds / 86400);
    const utcSecondOfDay = precedingUtcSeconds - utcDay * 86400;
    const utcHour = Math.floor(utcSecondOfDay / 3600);
    const utcMinute = Math.floor((utcSecondOfDay % 3600) / 60);
    const utcSecond = utcSecondOfDay % 60;
    const utcDate = civilFromDays(utcDay);
    if (
      utcHour !== 23 ||
      utcMinute !== 59 ||
      utcSecond !== 59 ||
      utcDate.day !== daysInMonth(utcDate.year, utcDate.month) ||
      !ANNOUNCED_LEAP_SECOND_DATE_SET.has(formatUtcDate(utcDate))
    )
      return undefined;
    return { referenceSecond: precedingUtcSeconds, leapPhase: 1, fraction };
  }

  const seconds = hour * 3600 + minute * 60 + second;
  return {
    referenceSecond: days * 86400 + seconds - offsetMinutes * 60,
    leapPhase: 0,
    fraction,
  };
}

function validateTimestamp(
  value: unknown,
  label: string,
  errors: string[],
): Rfc3339Timestamp | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") return undefined;
  const parsed = parseRfc3339Timestamp(value);
  if (parsed === undefined) {
    errors.push(
      `${label}: must be a valid RFC 3339 timestamp with real calendar, clock, and offset components`,
    );
    return undefined;
  }
  return parsed;
}

function scanForbiddenKeys(value: unknown, location: string, errors: string[]): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      scanForbiddenKeys(item, `${location}[${index}]`, errors);
    });
    return;
  }
  if (!isObject(value)) return;
  for (const [key, child] of Object.entries(value)) {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (FORBIDDEN_KEYS.has(normalized))
      errors.push(
        `${location}.${key}: forbidden approval, attestation, trust, or verdict field (EP-10)`,
      );
    scanForbiddenKeys(child, `${location}.${key}`, errors);
  }
}

function validateEnvelope(name: DocumentName, document: Record<string, unknown>, errors: string[]) {
  const label = `${DOCUMENT_FILES[name]}`;
  if (document.format !== FORMAT) errors.push(`${label}: format must be ${FORMAT}`);
  if (document.formatVersion !== FORMAT_VERSION)
    errors.push(`${label}: formatVersion must be ${FORMAT_VERSION}`);
  if (document.document !== name) errors.push(`${label}: document must be ${JSON.stringify(name)}`);
  if (typeof document.taskId !== "string" || document.taskId.length === 0)
    errors.push(`${label}: taskId must be a non-empty string`);

  const boundary = document.epistemicBoundary;
  if (isObject(boundary)) {
    if (boundary.selfAsserted !== true)
      errors.push(`${label}: epistemicBoundary.selfAsserted must be true`);
    if (boundary.grantsAuthority !== false)
      errors.push(`${label}: epistemicBoundary.grantsAuthority must be false`);
    if (typeof boundary.verificationNote !== "string" || boundary.verificationNote.trim() === "")
      errors.push(`${label}: epistemicBoundary.verificationNote must be a non-empty string`);
  }
}

function validateTaskDocument(
  document: Record<string, unknown>,
  context: ContributionContext,
  errors: string[],
): TaskState {
  const state: TaskState = { contractValid: false, contractErrors: [] };
  const taskContract = document.taskContract;
  if (!isObject(taskContract)) return state;

  const source = taskContract.source;
  if (typeof source !== "string" || source.length === 0) return state;
  if (hasUnpairedSurrogate(source))
    errors.push(
      "task.json: taskContract.source must be well-formed Unicode (no unpaired surrogates) so its UTF-8 bytes are exact",
    );

  const digest = taskContract.digest;
  const actualDigest = sha256Digest(source);
  if (typeof digest === "string" && digest !== actualDigest)
    errors.push(
      `task.json: taskContract.digest does not match the exact UTF-8 source bytes (expected ${actualDigest})`,
    );

  let parsed: unknown;
  try {
    parsed = JSON.parse(source) as unknown;
  } catch (error) {
    state.contractErrors.push(
      `embedded task contract is not valid JSON: ${(error as Error).message}`,
    );
  }
  if (parsed !== undefined) {
    if (!isObject(parsed)) {
      state.contractErrors.push("embedded task contract must be a JSON object");
    } else {
      for (const error of validateJsonSchema(context.taskSchema, parsed))
        state.contractErrors.push(`embedded task contract: ${error}`);
      for (const error of validateTaskSemantics(parsed, context.invariantIds))
        state.contractErrors.push(`embedded task contract: ${error}`);
    }
  }

  const validation = taskContract.validation;
  const claimedResult =
    isObject(validation) && typeof validation.result === "string" ? validation.result : undefined;
  const diagnostics =
    isObject(validation) && Array.isArray(validation.diagnostics)
      ? validation.diagnostics.filter(isString)
      : [];
  const computedResult = state.contractErrors.length === 0 ? "valid" : "invalid";
  if (claimedResult !== computedResult)
    errors.push(
      `task.json: taskContract.validation.result is ${JSON.stringify(claimedResult)} but independent validation determined ${computedResult}`,
    );
  if (claimedResult === "valid" && diagnostics.length > 0)
    errors.push("task.json: taskContract.validation.diagnostics must be empty for a valid result");
  if (claimedResult === "invalid" && diagnostics.length === 0)
    errors.push(
      "task.json: taskContract.validation.diagnostics must not be empty for an invalid result",
    );

  if (isObject(parsed)) {
    if (typeof document.taskId === "string" && parsed.taskId !== document.taskId)
      errors.push("task.json: taskId does not match the embedded Task Contract");
    if (
      typeof document.contractVersion === "string" &&
      parsed.contractVersion !== document.contractVersion
    )
      errors.push("task.json: contractVersion does not match the embedded Task Contract");
  }

  const alternative = taskContract.alternativeProcess;
  if (computedResult === "invalid") {
    if (!isObject(alternative)) {
      errors.push(
        "task.json: an invalid embedded Task Contract must be rejected unless taskContract.alternativeProcess is present",
      );
    } else if (typeof alternative.reference === "string") {
      const error = validateEvidenceReference(alternative.reference);
      if (error) errors.push(`task.json: taskContract.alternativeProcess.reference: ${error}`);
    }
  } else if (alternative !== undefined) {
    errors.push(
      "task.json: taskContract.alternativeProcess is only permitted for an invalid contract",
    );
  }

  if (computedResult === "valid" && isObject(parsed)) {
    state.contract = parsed;
    state.contractValid = true;
  }
  return state;
}

function validateChangesDocument(
  document: Record<string, unknown>,
  contract: Record<string, unknown> | undefined,
  errors: string[],
): ChangesState {
  const state: ChangesState = {
    scopePaths: new Set(),
    deviationPaths: new Set(),
  };
  const touched = new Map<string, { role: "path" | "previousPath"; index: number }>();
  const claimTouched = (value: string, role: "path" | "previousPath", index: number): void => {
    const existing = touched.get(value);
    if (existing) {
      if (existing.role === role && role === "path")
        errors.push(`changes.json: duplicate change path: ${value}`);
      else if (existing.role === role)
        errors.push(`changes.json: duplicate rename source path: ${value}`);
      else
        errors.push(
          `changes.json: touched path collision: ${value} is used as ${existing.role} by changes[${existing.index}] and as ${role} by changes[${index}]`,
        );
      return;
    }
    touched.set(value, { role, index });
  };
  const changes = Array.isArray(document.changes) ? document.changes : [];
  changes.forEach((raw, index) => {
    if (!isObject(raw)) return;
    const path = raw.path;
    if (typeof path === "string") {
      const pathError = validateContributionPath(path);
      if (pathError)
        errors.push(`changes.json: changes[${index}].path: ${pathError}: ${JSON.stringify(path)}`);
      claimTouched(path, "path", index);
      state.scopePaths.add(path);
    }
    if (raw.operation === "renamed") {
      if (typeof raw.previousPath !== "string") {
        errors.push(`changes.json: changes[${index}].previousPath is required for a renamed path`);
      } else {
        const previousError = validateContributionPath(raw.previousPath);
        if (previousError)
          errors.push(
            `changes.json: changes[${index}].previousPath: ${previousError}: ${JSON.stringify(raw.previousPath)}`,
          );
        if (raw.previousPath === path) {
          errors.push(`changes.json: changes[${index}].previousPath must differ from path`);
        } else {
          claimTouched(raw.previousPath, "previousPath", index);
          state.scopePaths.add(raw.previousPath);
        }
      }
    } else if (raw.previousPath !== undefined) {
      errors.push(
        `changes.json: changes[${index}].previousPath is only permitted for operation renamed`,
      );
    }
    validateEvidenceArray(raw.evidence, `changes.json: changes[${index}].evidence`, errors);
  });

  const deviations = Array.isArray(document.scopeDeviations) ? document.scopeDeviations : [];
  deviations.forEach((raw, index) => {
    if (!isObject(raw)) return;
    const path = raw.path;
    if (typeof path !== "string") return;
    const pathError = validateContributionPath(path);
    if (pathError)
      errors.push(
        `changes.json: scopeDeviations[${index}].path: ${pathError}: ${JSON.stringify(path)}`,
      );
    if (state.deviationPaths.has(path))
      errors.push(`changes.json: duplicate scope deviation path: ${path}`);
    state.deviationPaths.add(path);
    if (!state.scopePaths.has(path))
      errors.push(`changes.json: scope deviation path does not appear in changes: ${path}`);
    validateEvidenceArray(raw.evidence, `changes.json: scopeDeviations[${index}].evidence`, errors);
  });

  if (contract && isObject(contract.scope)) {
    const scope = {
      allowedPaths: stringArray(contract.scope.allowedPaths),
      forbiddenPaths: stringArray(contract.scope.forbiddenPaths),
    };
    if (scope.allowedPaths.length > 0) {
      for (const path of state.scopePaths) {
        if (!matchesScopePath(path, scope) && !state.deviationPaths.has(path))
          errors.push(
            `changes.json: touched path is outside task scope and is not disclosed in scopeDeviations: ${path}`,
          );
      }
    }
  }
  return state;
}

function verificationPlan(contract: Record<string, unknown> | undefined): Map<string, boolean> {
  const plan = new Map<string, boolean>();
  if (!contract || !Array.isArray(contract.verificationPlan)) return plan;
  for (const item of contract.verificationPlan) {
    if (isObject(item) && typeof item.id === "string") plan.set(item.id, item.required === true);
  }
  return plan;
}

function acceptanceCriterionIds(contract: Record<string, unknown> | undefined): Set<string> {
  const ids = new Set<string>();
  if (!contract || !Array.isArray(contract.acceptanceCriteria)) return ids;
  for (const item of contract.acceptanceCriteria) {
    if (isObject(item) && typeof item.id === "string") ids.add(item.id);
  }
  return ids;
}

function validateTestsDocument(
  document: Record<string, unknown>,
  contract: Record<string, unknown> | undefined,
  errors: string[],
): TestsState {
  const state: TestsState = {
    resultIds: new Set(),
    skippedIds: new Set(),
    notRunIds: new Set(),
    failedIds: new Set(),
    coveredCriterionIds: new Set(),
  };
  const plan = verificationPlan(contract);
  const criteria = acceptanceCriterionIds(contract);
  const results = Array.isArray(document.results) ? document.results : [];
  const statusCounts = { passed: 0, failed: 0, skipped: 0, "not-run": 0 };
  const resultsByPlanItem = new Map<string, { index: number; status?: string }>();
  const duplicatePlanItems = new Set<string>();

  for (const [index, raw] of results.entries()) {
    if (!isObject(raw)) continue;
    const id = raw.id;
    if (typeof id === "string") {
      if (state.resultIds.has(id)) errors.push(`tests.json: duplicate result id: ${id}`);
      state.resultIds.add(id);
    }
    const status = typeof raw.status === "string" ? raw.status : undefined;
    if (status && (TEST_STATUSES as readonly string[]).includes(status))
      statusCounts[status as keyof typeof statusCounts] += 1;
    if (status === "skipped" && typeof id === "string") state.skippedIds.add(id);
    if (status === "not-run" && typeof id === "string") state.notRunIds.add(id);
    if (status === "failed" && typeof id === "string") state.failedIds.add(id);

    const verificationItemId =
      typeof raw.verificationItemId === "string" ? raw.verificationItemId : undefined;
    if (verificationItemId !== undefined) {
      if (resultsByPlanItem.has(verificationItemId)) {
        duplicatePlanItems.add(verificationItemId);
        errors.push(
          `tests.json: multiple results reference verification plan item ${verificationItemId}; exactly one final result is required`,
        );
      } else {
        resultsByPlanItem.set(verificationItemId, { index, status });
      }
    }
    if (verificationItemId !== undefined && plan.size > 0) {
      if (!plan.has(verificationItemId))
        errors.push(
          `tests.json: results[${index}].verificationItemId is not in the task verificationPlan: ${verificationItemId}`,
        );
      else if (typeof raw.required === "boolean" && raw.required !== plan.get(verificationItemId))
        errors.push(
          `tests.json: results[${index}].required does not match the task verificationPlan item ${verificationItemId}`,
        );
    }
    if (raw.required === true && plan.size > 0 && verificationItemId === undefined)
      errors.push(
        `tests.json: results[${index}] is required and must identify a verificationItemId when the task has a verificationPlan`,
      );

    if (Array.isArray(raw.acceptanceCriterionIds)) {
      const seen = new Set<string>();
      for (const criterionId of raw.acceptanceCriterionIds) {
        if (typeof criterionId !== "string") continue;
        if (seen.has(criterionId))
          errors.push(
            `tests.json: results[${index}] repeats acceptance criterion id ${criterionId}`,
          );
        seen.add(criterionId);
        if (contract && !criteria.has(criterionId))
          errors.push(
            `tests.json: results[${index}] references unknown acceptance criterion id ${criterionId}`,
          );
        if (status === "passed") state.coveredCriterionIds.add(criterionId);
      }
    }

    const exitCode = raw.exitCode;
    if (status === "skipped" || status === "not-run") {
      if (exitCode !== undefined)
        errors.push(`tests.json: results[${index}] is ${status} and must not carry an exitCode`);
    } else if (status === "passed") {
      if (exitCode !== undefined && exitCode !== 0)
        errors.push(`tests.json: results[${index}] is passed but exitCode is not 0`);
      if (
        exitCode === undefined &&
        typeof raw.note !== "string" &&
        typeof raw.stdout !== "string" &&
        !(Array.isArray(raw.evidence) && raw.evidence.length > 0)
      )
        errors.push(
          `tests.json: results[${index}] is passed without an exitCode and needs note, stdout, or evidence`,
        );
    } else if (status === "failed") {
      if (exitCode === undefined)
        errors.push(`tests.json: results[${index}] is failed and must carry a non-zero exitCode`);
      else if (exitCode === 0)
        errors.push(`tests.json: results[${index}] is failed but exitCode is 0`);
    }

    const started = validateTimestamp(
      raw.startedAt,
      `tests.json: results[${index}].startedAt`,
      errors,
    );
    const finished = validateTimestamp(
      raw.finishedAt,
      `tests.json: results[${index}].finishedAt`,
      errors,
    );
    if (
      started !== undefined &&
      finished !== undefined &&
      compareRfc3339Timestamps(finished, started) < 0
    )
      errors.push(`tests.json: results[${index}].finishedAt precedes startedAt`);

    validateEvidenceArray(raw.evidence, `tests.json: results[${index}].evidence`, errors);
  }

  for (const [id, required] of plan) {
    if (required && !resultsByPlanItem.has(id))
      errors.push(`tests.json: required verificationPlan item has no result: ${id}`);
  }

  const summary = document.summary;
  if (isObject(summary)) {
    for (const [key, count] of [
      ["passed", statusCounts.passed],
      ["failed", statusCounts.failed],
      ["skipped", statusCounts.skipped],
      ["notRun", statusCounts["not-run"]],
    ] as const) {
      if (summary[key] !== count)
        errors.push(
          `tests.json: summary.${key} is ${String(summary[key])} but results contain ${count}`,
        );
      if (typeof summary[key] === "number" && summary[key] < 0)
        errors.push(`tests.json: summary.${key} must not be negative`);
    }
    let computedRequiredChecksPassed: boolean;
    if (plan.size > 0) {
      computedRequiredChecksPassed = [...plan.entries()]
        .filter(([, required]) => required)
        .every(([id]) => {
          const result = resultsByPlanItem.get(id);
          return result !== undefined && result.status === "passed" && !duplicatePlanItems.has(id);
        });
    } else {
      computedRequiredChecksPassed = results
        .filter((raw) => isObject(raw) && raw.required === true)
        .every((raw) => isObject(raw) && raw.status === "passed");
    }
    if (summary.requiredChecksPassed !== computedRequiredChecksPassed)
      errors.push(
        `tests.json: summary.requiredChecksPassed is ${String(summary.requiredChecksPassed)} but required checks ${computedRequiredChecksPassed ? "all passed" : "did not all pass"}`,
      );
  }

  return state;
}

function validateInvariantChecksDocument(
  document: Record<string, unknown>,
  contract: Record<string, unknown> | undefined,
  context: ContributionContext,
  errors: string[],
): InvariantState {
  const state: InvariantState = { statuses: new Map() };
  const checks = Array.isArray(document.checks) ? document.checks : [];
  for (const [index, raw] of checks.entries()) {
    if (!isObject(raw)) continue;
    const invariantId = raw.invariantId;
    if (typeof invariantId !== "string") continue;
    if (!context.invariantIds.has(invariantId))
      errors.push(
        `invariant-checks.json: checks[${index}] references unknown invariant ${invariantId}`,
      );
    if (state.statuses.has(invariantId))
      errors.push(`invariant-checks.json: duplicate invariant reference ${invariantId}`);
    else if (typeof raw.status === "string") state.statuses.set(invariantId, raw.status);
    if (raw.status === "pass" && (typeof raw.method !== "string" || raw.method.trim() === ""))
      errors.push(
        `invariant-checks.json: checks[${index}] claims pass without identifying its method`,
      );
    validateEvidenceArray(raw.evidence, `invariant-checks.json: checks[${index}].evidence`, errors);
  }

  if (contract && Array.isArray(contract.invariants)) {
    for (const invariantId of contract.invariants) {
      if (typeof invariantId === "string" && !state.statuses.has(invariantId))
        errors.push(`invariant-checks.json: task invariant has no check entry: ${invariantId}`);
    }
  }
  return state;
}

function validateProvenanceDocument(document: Record<string, unknown>, errors: string[]): void {
  const entries = Array.isArray(document.entries) ? document.entries : [];
  const ids = new Set<string>();
  for (const [index, raw] of entries.entries()) {
    if (!isObject(raw)) continue;
    const id = raw.id;
    if (typeof id === "string") {
      if (ids.has(id)) errors.push(`provenance.json: duplicate entry id: ${id}`);
      ids.add(id);
    }
    const assurance = raw.assurance;
    if (
      typeof assurance === "string" &&
      (ASSURANCE_LABELS as readonly string[]).includes(assurance)
    ) {
      const authentication = raw.authentication;
      if (assurance === "authenticated") {
        if (!isObject(authentication)) {
          errors.push(
            `provenance.json: entries[${index}] claims authenticated assurance without an authentication mechanism and reference`,
          );
        } else {
          if (
            typeof authentication.mechanism !== "string" ||
            authentication.mechanism.trim() === ""
          )
            errors.push(
              `provenance.json: entries[${index}].authentication.mechanism must be non-empty`,
            );
          if (typeof authentication.reference === "string") {
            const error = validateEvidenceReference(authentication.reference);
            if (error)
              errors.push(`provenance.json: entries[${index}].authentication.reference: ${error}`);
          }
        }
      } else if (authentication !== undefined) {
        errors.push(
          `provenance.json: entries[${index}] has authentication data but assurance is ${assurance}`,
        );
      }
      if (
        assurance === "host-recorded" &&
        (typeof raw.recordedBy !== "string" || raw.recordedBy.trim() === "")
      )
        errors.push(
          `provenance.json: entries[${index}] is host-recorded and must identify recordedBy`,
        );
    }
    if (typeof raw.reference === "string") {
      const error = validateEvidenceReference(raw.reference);
      if (error) errors.push(`provenance.json: entries[${index}].reference: ${error}`);
    }
  }
}

function validateLimitationsDocument(
  document: Record<string, unknown>,
  state: PackageState,
  errors: string[],
): void {
  const limitations = Array.isArray(document.limitations) ? document.limitations : [];
  const ids = new Set<string>();
  const entries: Array<{ kind?: string; reference?: string }> = [];
  for (const raw of limitations) {
    if (!isObject(raw)) continue;
    if (typeof raw.id === "string") {
      if (ids.has(raw.id)) errors.push(`limitations.json: duplicate limitation id: ${raw.id}`);
      ids.add(raw.id);
    }
    entries.push({
      kind: typeof raw.kind === "string" ? raw.kind : undefined,
      reference: typeof raw.reference === "string" ? raw.reference : undefined,
    });
    validateEvidenceArray(raw.evidence, "limitations.json: limitations[].evidence", errors);
  }
  const has = (kind: string, reference: string): boolean =>
    entries.some((entry) => entry.kind === kind && entry.reference === reference);

  if (state.tests) {
    for (const id of state.tests.skippedIds)
      if (!has("skipped-check", id))
        errors.push(`limitations.json: skipped check is not disclosed: ${id}`);
    for (const id of state.tests.notRunIds)
      if (!has("not-run-check", id))
        errors.push(`limitations.json: not-run check is not disclosed: ${id}`);
    for (const id of state.tests.failedIds)
      if (!has("failed-check", id))
        errors.push(`limitations.json: failed check is not disclosed: ${id}`);
  }
  if (state.invariants) {
    for (const [id, status] of state.invariants.statuses) {
      if (status === "fail" && !has("invariant-fail", id))
        errors.push(`limitations.json: failed invariant check is not disclosed: ${id}`);
      if (status === "not-checked" && !has("invariant-not-checked", id))
        errors.push(`limitations.json: unchecked invariant is not disclosed: ${id}`);
      if (status === "unknown" && !has("invariant-unknown", id))
        errors.push(`limitations.json: unknown invariant status is not disclosed: ${id}`);
    }
  }
  if (state.changes) {
    for (const path of state.changes.deviationPaths)
      if (!has("scope-deviation", path))
        errors.push(`limitations.json: scope deviation is not disclosed: ${path}`);
  }
  if (state.task.contract && state.tests) {
    for (const criterionId of acceptanceCriterionIds(state.task.contract)) {
      if (
        !state.tests.coveredCriterionIds.has(criterionId) &&
        !has("incomplete-acceptance-criterion", criterionId)
      )
        errors.push(
          `limitations.json: acceptance criterion is not covered by a passing result and is not disclosed: ${criterionId}`,
        );
    }
  }

  for (const entry of entries) {
    const reference = entry.reference;
    if (!reference) continue;
    if (entry.kind === "skipped-check" && state.tests && !state.tests.skippedIds.has(reference))
      errors.push(
        `limitations.json: skipped-check reference does not name a skipped result: ${reference}`,
      );
    if (entry.kind === "not-run-check" && state.tests && !state.tests.notRunIds.has(reference))
      errors.push(
        `limitations.json: not-run-check reference does not name a not-run result: ${reference}`,
      );
    if (entry.kind === "failed-check" && state.tests && !state.tests.failedIds.has(reference))
      errors.push(
        `limitations.json: failed-check reference does not name a failed result: ${reference}`,
      );
    if (
      entry.kind === "invariant-fail" &&
      state.invariants &&
      state.invariants.statuses.get(reference) !== "fail"
    )
      errors.push(
        `limitations.json: invariant-fail reference does not name a failed invariant: ${reference}`,
      );
    if (
      entry.kind === "invariant-not-checked" &&
      state.invariants &&
      state.invariants.statuses.get(reference) !== "not-checked"
    )
      errors.push(
        `limitations.json: invariant-not-checked reference does not name an unchecked invariant: ${reference}`,
      );
    if (
      entry.kind === "invariant-unknown" &&
      state.invariants &&
      state.invariants.statuses.get(reference) !== "unknown"
    )
      errors.push(
        `limitations.json: invariant-unknown reference does not name an unknown invariant: ${reference}`,
      );
    if (
      entry.kind === "scope-deviation" &&
      state.changes &&
      !state.changes.deviationPaths.has(reference)
    )
      errors.push(
        `limitations.json: scope-deviation reference does not name a declared deviation: ${reference}`,
      );
    if (
      entry.kind === "incomplete-acceptance-criterion" &&
      state.task.contract &&
      !acceptanceCriterionIds(state.task.contract).has(reference)
    )
      errors.push(
        `limitations.json: incomplete-acceptance-criterion reference is not a task criterion: ${reference}`,
      );
  }
}

export function validateContributionPackage(
  documents: Partial<Record<DocumentName, unknown>>,
  context: ContributionContext,
): string[] {
  const errors: string[] = [];
  const present: Partial<Record<DocumentName, Record<string, unknown>>> = {};

  for (const name of DOCUMENT_NAMES) {
    const document = documents[name];
    const file = DOCUMENT_FILES[name];
    if (document === undefined) {
      errors.push(`${file}: missing package document`);
      continue;
    }
    for (const error of validateJsonSchema(context.schemas[name], document))
      errors.push(`${file}: ${error}`);
    if (!isObject(document)) {
      errors.push(`${file}: document must be a JSON object`);
      continue;
    }
    present[name] = document;
    validateEnvelope(name, document, errors);
    scanForbiddenKeys(document, file, errors);
  }

  const taskIds = sortedUnique(
    DOCUMENT_NAMES.map((name) => present[name]?.taskId).filter(
      (value): value is string => typeof value === "string",
    ),
  );
  if (taskIds.length > 1)
    errors.push(`cross-document: taskId mismatch across documents: ${taskIds.join(", ")}`);

  const state: PackageState = {
    task: { contractValid: false, contractErrors: [] },
  };

  const taskDocument = present.task;
  if (taskDocument) state.task = validateTaskDocument(taskDocument, context, errors);

  const changesDocument = present.changes;
  if (changesDocument)
    state.changes = validateChangesDocument(changesDocument, state.task.contract, errors);

  const testsDocument = present.tests;
  if (testsDocument)
    state.tests = validateTestsDocument(testsDocument, state.task.contract, errors);

  const invariantDocument = present["invariant-checks"];
  if (invariantDocument)
    state.invariants = validateInvariantChecksDocument(
      invariantDocument,
      state.task.contract,
      context,
      errors,
    );

  const provenanceDocument = present.provenance;
  if (provenanceDocument) validateProvenanceDocument(provenanceDocument, errors);

  const limitationsDocument = present.limitations;
  if (limitationsDocument) validateLimitationsDocument(limitationsDocument, state, errors);

  return errors;
}

interface ReadResult {
  data?: unknown;
  error?: string;
  failed: boolean;
}

function readContributionDocument(path: string): ReadResult {
  if (!existsSync(path)) return { failed: false };
  const bytes = readFileSync(path);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { failed: true, error: "file is not valid UTF-8" };
  }
  if (text.startsWith("\uFEFF")) return { failed: true, error: "file must not start with a BOM" };
  if (text.includes("\r")) return { failed: true, error: "file must use LF line endings (no CR)" };
  try {
    const data = JSON.parse(text) as unknown;
    const duplicate = findDuplicateJsonKey(text);
    if (duplicate) return { failed: true, error: duplicate };
    return { data, failed: false };
  } catch (error) {
    return { failed: true, error: `invalid JSON: ${(error as Error).message}` };
  }
}

export function validateContributionPackageDir(
  directory: string,
  context: ContributionContext,
): string[] {
  const documents: Partial<Record<DocumentName, unknown>> = {};
  const errors: string[] = [];
  const failedReads = new Set<DocumentName>();

  for (const name of DOCUMENT_NAMES) {
    const file = DOCUMENT_FILES[name];
    const result = readContributionDocument(resolve(directory, file));
    if (result.error) {
      errors.push(`${file}: ${result.error}`);
      failedReads.add(name);
    }
    if (result.data !== undefined) documents[name] = result.data;
  }

  const packageErrors = validateContributionPackage(documents, context).filter((error) => {
    for (const name of failedReads) {
      if (error.startsWith(`${DOCUMENT_FILES[name]}: missing package document`)) return false;
    }
    return true;
  });
  return [...errors, ...packageErrors];
}

export function loadContributionContext(root = ROOT): ContributionContext {
  const schemas = {} as Record<DocumentName, unknown>;
  for (const name of DOCUMENT_NAMES) {
    const path = resolve(root, SCHEMA_PATHS[name]);
    if (!existsSync(path)) throw new Error(`missing schema file ${SCHEMA_PATHS[name]}`);
    schemas[name] = JSON.parse(readFileSync(path, "utf8")) as unknown;
  }
  const taskSchemaPath = resolve(root, TASK_SCHEMA_PATH);
  if (!existsSync(taskSchemaPath)) throw new Error(`missing task schema ${TASK_SCHEMA_PATH}`);
  const taskSchema = JSON.parse(readFileSync(taskSchemaPath, "utf8")) as unknown;
  const invariantsPath = resolve(root, INVARIANTS_PATH);
  if (!existsSync(invariantsPath)) throw new Error(`missing invariant registry ${INVARIANTS_PATH}`);
  const invariants = JSON.parse(readFileSync(invariantsPath, "utf8")) as unknown;
  const invariantIds = new Set<string>();
  if (isObject(invariants) && Array.isArray(invariants.invariants)) {
    for (const invariant of invariants.invariants) {
      if (isObject(invariant) && typeof invariant.id === "string") invariantIds.add(invariant.id);
    }
  }
  return { schemas, taskSchema, invariantIds };
}

function main(): void {
  let context: ContributionContext;
  try {
    context = loadContributionContext();
  } catch (error) {
    console.error(`validate-contribution: ${(error as Error).message}`);
    process.exit(1);
  }
  const args = process.argv.slice(2);
  const directories = args.length
    ? args
    : [".agent/contribution/examples/valid-minimal", ".agent/contribution/examples/valid-full"];
  let failed = false;
  for (const directory of directories) {
    const resolved = resolve(ROOT, directory);
    const errors = validateContributionPackageDir(resolved, context);
    if (errors.length > 0) {
      failed = true;
      for (const error of errors) console.error(`validate-contribution: ${directory}: ${error}`);
    } else {
      console.log(`validate-contribution: ${directory} OK`);
    }
  }
  if (failed) process.exit(1);
  console.log("validate-contribution: OK");
}

if (import.meta.main) main();
