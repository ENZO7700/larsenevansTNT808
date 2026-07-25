<?php

declare(strict_types=1);

namespace Leavs\Agent\Scanner;

use Leavs\Agent\Support\PathGuard;

/**
 * Validates provider checksum maps independently of WordPress I/O.
 * Accepts MD5 (WP core) or SHA-256. Manifest still uses SHA-256.
 */
final class ChecksumVerifier
{
    /**
     * @param array<string, string> $checksums path => hash
     * @return array{
     *   integrityStatus: string,
     *   findings: list<array{relativePath: string, kind: string, expected?: string, actual?: string}>
     * }
     */
    public function verify(string $root, array $checksums): array
    {
        if ($checksums === []) {
            return [
                'integrityStatus' => 'unavailable',
                'findings' => [],
            ];
        }

        $findings = [];
        foreach ($checksums as $path => $expected) {
            if (!PathGuard::isSafeRelative($path)) {
                $findings[] = [
                    'relativePath' => $path,
                    'kind' => 'invalid_checksum_path',
                ];
                continue;
            }
            $expected = strtolower(trim($expected));
            $algo = match (strlen($expected)) {
                32 => 'md5',
                64 => 'sha256',
                default => null,
            };
            if ($algo === null || !preg_match('/^[a-f0-9]+$/', $expected)) {
                $findings[] = [
                    'relativePath' => $path,
                    'kind' => 'invalid_checksum',
                    'expected' => $expected,
                ];
                continue;
            }

            $full = PathGuard::resolveUnderRoot($root, $path);
            if ($full === null || !file_exists($full)) {
                $findings[] = [
                    'relativePath' => $path,
                    'kind' => 'missing',
                    'expected' => $expected,
                ];
                continue;
            }
            if (is_link($full) || !is_file($full)) {
                $findings[] = [
                    'relativePath' => $path,
                    'kind' => 'unsafe_file_type',
                ];
                continue;
            }
            $actual = @hash_file($algo, $full);
            if ($actual === false) {
                $findings[] = [
                    'relativePath' => $path,
                    'kind' => 'unreadable',
                ];
                continue;
            }
            if (!hash_equals($expected, strtolower($actual))) {
                $findings[] = [
                    'relativePath' => $path,
                    'kind' => 'mismatch',
                    'expected' => $expected,
                    'actual' => $actual,
                ];
            }
        }

        return [
            'integrityStatus' => 'verified',
            'findings' => $findings,
        ];
    }
}
