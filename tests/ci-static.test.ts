import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");

type PackageJson = { scripts?: Record<string, string> };

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function bunRunCommand(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;
  return /^bun run [A-Za-z0-9:._-]+(?:\s+.*)?$/.test(trimmed) ? trimmed : null;
}

function workflowStaticCommands(workflow: string): string[] {
  const lines = workflow.split(/\r?\n/);
  const commands: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i]!.match(/^(\s*)run:\s*(.*)$/);
    if (!match) continue;
    const runIndent = match[1]!.length;
    const value = match[2]!.trim();

    if (value === "|" || value === ">") {
      for (let j = i + 1; j < lines.length; j++) {
        const line = lines[j]!;
        if (line.trim() === "") continue;
        if (indentOf(line) <= runIndent) break;
        const command = bunRunCommand(line);
        if (command) commands.push(command);
      }
      continue;
    }

    const command = bunRunCommand(value.replace(/^(['"])(.*)\1$/, "$2"));
    if (command) commands.push(command);
  }

  return commands;
}

function packageStaticCommands(script: string): string[] {
  return script
    .split("&&")
    .map((part) => part.trim())
    .filter(Boolean);
}

test("ci:static mirrors every bun run step in control-plane.yml", () => {
  const packageJson = JSON.parse(
    readFileSync(resolve(root, "package.json"), "utf8"),
  ) as PackageJson;
  const ciStatic = packageJson.scripts?.["ci:static"];
  expect(ciStatic).toBeString();
  expect(ciStatic!.length).toBeGreaterThan(0);

  const workflow = readFileSync(resolve(root, ".github/workflows/control-plane.yml"), "utf8");
  const workflowCommands = workflowStaticCommands(workflow);
  expect(workflowCommands.length).toBeGreaterThan(0);

  expect(packageStaticCommands(ciStatic!)).toEqual(workflowCommands);
});
