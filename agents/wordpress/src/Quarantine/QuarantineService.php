<?php

declare(strict_types=1);

namespace Leavs\Agent\Quarantine;

use Leavs\Agent\Support\PathGuard;

/**
 * Safe quarantine: realpath, root check, anti-symlink, pre-hash before move.
 * Quarantine lives outside web root. No automatic delete.
 */
final class QuarantineService
{
    /**
     * @return array{status: string, sha256?: string, token?: string, message?: string}
     */
    public function apply(string $abspath, string $relativePath, string $expectedSha256): array
    {
        if (!PathGuard::isSafeRelative($relativePath)) {
            return ['status' => 'failed', 'message' => 'invalid_path'];
        }

        $source = PathGuard::resolveUnderRoot($abspath, $relativePath);
        if ($source === null || !is_file($source) || is_link($source)) {
            return ['status' => 'failed', 'message' => 'source_unavailable'];
        }

        $actual = hash_file('sha256', $source);
        if ($actual === false) {
            return ['status' => 'failed', 'message' => 'unreadable'];
        }
        if (!hash_equals(strtolower($expectedSha256), strtolower($actual))) {
            return [
                'status' => 'conflict',
                'sha256' => $actual,
                'message' => 'hash_drift_rescan_required',
            ];
        }

        $qRoot = $this->quarantineRoot($abspath);
        if ($qRoot === null) {
            return ['status' => 'failed', 'message' => 'no_safe_quarantine_location'];
        }

        $token = bin2hex(random_bytes(16));
        $destDir = $qRoot . DIRECTORY_SEPARATOR . $token;
        if (!mkdir($destDir, 0700, true) && !is_dir($destDir)) {
            return ['status' => 'failed', 'message' => 'mkdir_failed'];
        }

        $dest = $destDir . DIRECTORY_SEPARATOR . 'payload.bin';
        // Final recheck immediately before move
        $rehash = hash_file('sha256', $source);
        if ($rehash === false || !hash_equals(strtolower($expectedSha256), strtolower($rehash))) {
            return ['status' => 'conflict', 'message' => 'hash_drift_before_move'];
        }

        if (!@rename($source, $dest)) {
            if (!@copy($source, $dest) || !@unlink($source)) {
                return ['status' => 'failed', 'message' => 'move_failed'];
            }
        }
        @chmod($dest, 0600);

        // metadata
        file_put_contents(
            $destDir . DIRECTORY_SEPARATOR . 'meta.json',
            json_encode([
                'relativePath' => $relativePath,
                'sha256' => $actual,
                'quarantinedAt' => gmdate('c'),
            ], JSON_THROW_ON_ERROR),
        );
        @chmod($destDir . DIRECTORY_SEPARATOR . 'meta.json', 0600);

        return [
            'status' => 'applied',
            'sha256' => $actual,
            'token' => $token,
        ];
    }

    /**
     * @return array{status: string, message?: string}
     */
    public function restore(
        string $abspath,
        string $relativePath,
        string $expectedQuarantineSha256,
        string $token,
        string $onConflict = 'abort',
    ): array {
        if (!PathGuard::isSafeRelative($relativePath)) {
            return ['status' => 'failed', 'message' => 'invalid_path'];
        }
        if ($token === '' || !preg_match('/^[a-f0-9]{32}$/', $token)) {
            // try locate by meta if token empty — not supported without token
            return ['status' => 'failed', 'message' => 'token_required'];
        }

        $qRoot = $this->quarantineRoot($abspath);
        if ($qRoot === null) {
            return ['status' => 'failed', 'message' => 'no_safe_quarantine_location'];
        }

        $payload = $qRoot . DIRECTORY_SEPARATOR . $token . DIRECTORY_SEPARATOR . 'payload.bin';
        if (!is_file($payload) || is_link($payload)) {
            return ['status' => 'failed', 'message' => 'quarantine_missing'];
        }

        $qHash = hash_file('sha256', $payload);
        if ($qHash === false || !hash_equals(strtolower($expectedQuarantineSha256), strtolower($qHash))) {
            return ['status' => 'failed', 'message' => 'quarantine_hash_mismatch'];
        }

        $target = PathGuard::resolveUnderRoot($abspath, $relativePath);
        if ($target === null) {
            return ['status' => 'failed', 'message' => 'invalid_target'];
        }

        if (file_exists($target)) {
            if ($onConflict === 'export') {
                $export = $qRoot . DIRECTORY_SEPARATOR . $token . DIRECTORY_SEPARATOR . 'export-conflict.bin';
                @copy($payload, $export);
                return ['status' => 'failed', 'message' => 'target_exists_exported'];
            }
            return ['status' => 'failed', 'message' => 'target_exists_no_overwrite'];
        }

        $dir = dirname($target);
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
            return ['status' => 'failed', 'message' => 'target_dir_failed'];
        }

        if (!@rename($payload, $target)) {
            if (!@copy($payload, $target)) {
                return ['status' => 'failed', 'message' => 'restore_move_failed'];
            }
            @unlink($payload);
        }

        return ['status' => 'restored'];
    }

    private function quarantineRoot(string $abspath): ?string
    {
        $absReal = realpath($abspath);
        if ($absReal === false) {
            return null;
        }
        $parent = dirname($absReal);
        if ($parent === $absReal || $parent === '/' || $parent === '.') {
            return null;
        }
        $q = $parent . DIRECTORY_SEPARATOR . '.leavs-quarantine';
        if (!is_dir($q)) {
            if (!@mkdir($q, 0700, true) && !is_dir($q)) {
                return null;
            }
        }
        $qReal = realpath($q);
        if ($qReal === false) {
            return null;
        }
        // Must NOT be inside web root
        if ($qReal === $absReal || str_starts_with($qReal, $absReal . DIRECTORY_SEPARATOR)) {
            return null;
        }
        return $qReal;
    }
}
