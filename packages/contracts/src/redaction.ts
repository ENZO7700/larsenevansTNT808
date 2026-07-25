const SECRET_PATTERNS: RegExp[] = [
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  /(api[_-]?key|secret|password|token|auth|AUTH_KEY|SECURE_AUTH_KEY)\s*[=:]\s*['"]?[^'"\s*]{4,}/gi,
  /define\s*\(\s*['"]AUTH_KEY['"]\s*,\s*['"][^'"]+['"]\s*\)/gi,
  /define\s*\(\s*['"]SECURE_AUTH_KEY['"]\s*,\s*['"][^'"]+['"]\s*\)/gi,
  /define\s*\(\s*['"]LOGGED_IN_KEY['"]\s*,\s*['"][^'"]+['"]\s*\)/gi,
  /define\s*\(\s*['"]NONCE_KEY['"]\s*,\s*['"][^'"]+['"]\s*\)/gi,
  /define\s*\(\s*['"]AUTH_SALT['"]\s*,\s*['"][^'"]+['"]\s*\)/gi,
  /define\s*\(\s*['"]SECURE_AUTH_SALT['"]\s*,\s*['"][^'"]+['"]\s*\)/gi,
  /define\s*\(\s*['"]LOGGED_IN_SALT['"]\s*,\s*['"][^'"]+['"]\s*\)/gi,
  /define\s*\(\s*['"]NONCE_SALT['"]\s*,\s*['"][^'"]+['"]\s*\)/gi,
  /sk-[A-Za-z0-9]{20,}/g,
  /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
];

const REDACTED = "[REDACTED]";

export function redactSecrets(input: string): string {
  let out = input;
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, REDACTED);
  }
  return out;
}

export function clipSnippet(input: string, maxLen = 240): string {
  const oneLine = input.replace(/\r?\n/g, " ").trim();
  const redacted = redactSecrets(oneLine);
  if (redacted.length <= maxLen) {
    return redacted;
  }
  return `${redacted.slice(0, maxLen - 1)}…`;
}

export function digestPlaceholder(label: string, length = 16): string {
  return `${label}:[digest:${length}]`;
}
