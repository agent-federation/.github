export type Gate = { id: string; name: string; command: string; repos: string[] };

export type FederationSpecResult =
  | { ok: true; repositories: Record<string, unknown>; integrationGates: Gate[] }
  | { ok: false; error: string };

export type EnginePinResult = { ok: true; commit: string } | { ok: false; error: string };

const SKIP_SIGNAL = /\bskip(ped)?\b/i;

export function isSha(value: unknown): boolean {
  // Preserve the original RegExp.test coercion semantics for non-string values.
  return /^[0-9a-f]{40}$/.test(value as string);
}

export function validateEnginePin(spec: unknown): EnginePinResult {
  const enginePins = (spec as { enginePins?: unknown }).enginePins;
  const enginePin =
    enginePins && typeof enginePins === "object"
      ? (enginePins as Record<string, unknown>)["uia-core-001"]
      : undefined;
  const engineCommit =
    enginePin && typeof enginePin === "object"
      ? (enginePin as Record<string, unknown>).commit
      : undefined;
  if (typeof engineCommit !== "string" || engineCommit.length === 0) {
    return {
      ok: false,
      error: 'compat-spec.json: enginePins["uia-core-001"].commit is missing or empty',
    };
  }
  if (!isSha(engineCommit)) {
    return {
      ok: false,
      error: `compat-spec.json: enginePins["uia-core-001"].commit is not a 40-hex SHA (${engineCommit})`,
    };
  }
  return { ok: true, commit: engineCommit };
}

export function validateRepositoryPins(
  repositories: Record<string, { pinnedSha: unknown }>,
): string[] {
  const errors: string[] = [];
  for (const [name, repo] of Object.entries(repositories)) {
    if (!isSha(repo.pinnedSha)) {
      errors.push(`${name}: pinnedSha is not a 40-hex SHA (${repo.pinnedSha})`);
    }
  }
  return errors;
}

export function parseFederationSpec(parsed: unknown): FederationSpecResult {
  const spec = parsed as { repositories?: unknown; integrationGates?: unknown };
  if (!spec.repositories || typeof spec.repositories !== "object") {
    return { ok: false, error: "compat-spec.json: repositories must be an object" };
  }
  if (!Array.isArray(spec.integrationGates)) {
    return { ok: false, error: "compat-spec.json: integrationGates must be an array" };
  }
  const repos = spec.repositories as Record<string, unknown>;
  const gates: Gate[] = [];
  const ids = new Set<string>();
  for (const [index, raw] of spec.integrationGates.entries()) {
    if (!raw || typeof raw !== "object") {
      return { ok: false, error: `integrationGates[${index}] must be an object` };
    }
    const gate = raw as Record<string, unknown>;
    if (typeof gate.id !== "string" || gate.id.length === 0) {
      return {
        ok: false,
        error: `integrationGates[${index}].id must be a non-empty string`,
      };
    }
    if (ids.has(gate.id)) {
      return { ok: false, error: `duplicate integration gate id: ${gate.id}` };
    }
    ids.add(gate.id);
    if (typeof gate.name !== "string" || gate.name.length === 0) {
      return { ok: false, error: `${gate.id}: name must be a non-empty string` };
    }
    if (typeof gate.command !== "string" || gate.command.length === 0) {
      return { ok: false, error: `${gate.id}: command must be a non-empty string` };
    }
    if (!Array.isArray(gate.repos) || gate.repos.some((r) => typeof r !== "string")) {
      return { ok: false, error: `${gate.id}: repos must be an array of strings` };
    }
    for (const repo of gate.repos as string[]) {
      if (!(repo in repos)) {
        return { ok: false, error: `${gate.id}: unknown repository dependency ${repo}` };
      }
    }
    gates.push({
      id: gate.id,
      name: gate.name,
      command: gate.command,
      repos: gate.repos as string[],
    });
  }
  if (gates.length === 0) {
    return { ok: false, error: "compat-spec.json: integrationGates must not be empty" };
  }
  return { ok: true, repositories: repos, integrationGates: gates };
}

export function resolveCommand(
  command: string,
  repoPaths: Readonly<Record<string, string>>,
  tempPackage?: string,
): string {
  let resolved = command;
  const repoNames = Object.keys(repoPaths).sort((a, b) => b.length - a.length);
  for (const repo of repoNames) {
    const path = repoPaths[repo]!;
    resolved = resolved.replaceAll(`$PWD/../${repo}`, path);
    resolved = resolved.replaceAll(`../${repo}`, path);
  }
  if (tempPackage) resolved = resolved.replaceAll("/tmp/cb-pap-package", tempPackage);
  return resolved;
}

export function hasSkipSignal(...outputs: string[]): boolean {
  return outputs.some((output) => SKIP_SIGNAL.test(output));
}
