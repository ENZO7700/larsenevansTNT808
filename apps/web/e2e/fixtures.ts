import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const here = dirname(fileURLToPath(import.meta.url));
const fixturesRoot = join(here, "../../../agents/wordpress/tests/fixtures");

/** Inert PHP fixtures only — never live malware samples. */
export const INERT_FIXTURES = {
  directEval: {
    diskPath: join(fixturesRoot, "suspect/direct-eval.php"),
    relativePath: "wp-content/plugins/leavs-fixtures/direct-eval.php",
    ruleId: "ast.eval.direct",
    kind: "ast_sink",
  },
  cleanPlugin: {
    diskPath: join(fixturesRoot, "clean-plugin/clean-plugin.php"),
    relativePath: "wp-content/plugins/clean-plugin/clean-plugin.php",
    ruleId: "informational.clean",
    kind: "informational",
  },
} as const;

export function loadInertFinding(key: keyof typeof INERT_FIXTURES) {
  const meta = INERT_FIXTURES[key];
  const source = readFileSync(meta.diskPath, "utf8");
  // Redacted-style snippet: short, no secrets — mirrors agent redaction budget
  const snippet = source
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join(" ")
    .slice(0, 120);
  const sha256 = createHash("sha256").update(source, "utf8").digest("hex");
  return { ...meta, source, snippet, sha256 };
}
