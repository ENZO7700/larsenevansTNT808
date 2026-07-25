<?php

declare(strict_types=1);

namespace Leavs\Agent\Support;

final class Redaction
{
    private const MAX_SNIPPET = 240;

    /** @var list<string> */
    private const PATTERNS = [
        '/Bearer\s+[A-Za-z0-9\-._~+\/]+=*/i',
        '/(api[_-]?key|secret|password|token|auth|AUTH_KEY|SECURE_AUTH_KEY)\s*[=:]\s*[\'"]?[^\'"\s*]{4,}/i',
        '/define\s*\(\s*[\'"]AUTH_KEY[\'"]\s*,\s*[\'"][^\'"]+[\'"]\s*\)/i',
        '/define\s*\(\s*[\'"]SECURE_AUTH_KEY[\'"]\s*,\s*[\'"][^\'"]+[\'"]\s*\)/i',
        '/define\s*\(\s*[\'"]LOGGED_IN_KEY[\'"]\s*,\s*[\'"][^\'"]+[\'"]\s*\)/i',
        '/define\s*\(\s*[\'"]NONCE_KEY[\'"]\s*,\s*[\'"][^\'"]+[\'"]\s*\)/i',
        '/define\s*\(\s*[\'"]AUTH_SALT[\'"]\s*,\s*[\'"][^\'"]+[\'"]\s*\)/i',
        '/define\s*\(\s*[\'"]SECURE_AUTH_SALT[\'"]\s*,\s*[\'"][^\'"]+[\'"]\s*\)/i',
        '/define\s*\(\s*[\'"]LOGGED_IN_SALT[\'"]\s*,\s*[\'"][^\'"]+[\'"]\s*\)/i',
        '/define\s*\(\s*[\'"]NONCE_SALT[\'"]\s*,\s*[\'"][^\'"]+[\'"]\s*\)/i',
        '/sk-[A-Za-z0-9]{20,}/',
        '/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/',
    ];

    public static function redact(string $input): string
    {
        $out = $input;
        foreach (self::PATTERNS as $pattern) {
            $out = preg_replace($pattern, '[REDACTED]', $out) ?? $out;
        }
        return $out;
    }

    public static function clipSnippet(string $input, int $maxLen = self::MAX_SNIPPET): string
    {
        $oneLine = preg_replace('/\r?\n/', ' ', $input) ?? $input;
        $oneLine = trim($oneLine);
        $redacted = self::redact($oneLine);
        if (strlen($redacted) <= $maxLen) {
            return $redacted;
        }
        return substr($redacted, 0, $maxLen - 1) . '…';
    }
}
