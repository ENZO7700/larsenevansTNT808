<?php

declare(strict_types=1);

namespace Leavs\Agent\Support;

final class PathGuard
{
    public static function isSafeRelative(string $path): bool
    {
        if ($path === '' || str_contains($path, "\0")) {
            return false;
        }
        if (str_starts_with($path, '/') || str_starts_with($path, '\\')) {
            return false;
        }
        if (preg_match('/^[a-zA-Z]:[\\\\\\/]/', $path) === 1) {
            return false;
        }
        if (str_contains($path, '\\')) {
            return false;
        }
        $parts = explode('/', $path);
        foreach ($parts as $part) {
            if ($part === '..') {
                return false;
            }
        }
        return true;
    }

    public static function resolveUnderRoot(string $root, string $relative): ?string
    {
        if (!self::isSafeRelative($relative)) {
            return null;
        }
        $rootReal = realpath($root);
        if ($rootReal === false) {
            return null;
        }
        $candidate = $rootReal . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relative);
        $real = realpath($candidate);
        if ($real === false) {
            // File may not exist yet (restore) — still check prefix of normalized path
            $normalized = self::normalizeJoin($rootReal, $relative);
            if (!str_starts_with($normalized, $rootReal . DIRECTORY_SEPARATOR) && $normalized !== $rootReal) {
                return null;
            }
            return $normalized;
        }
        if ($real !== $rootReal && !str_starts_with($real, $rootReal . DIRECTORY_SEPARATOR)) {
            return null;
        }
        return $real;
    }

    private static function normalizeJoin(string $rootReal, string $relative): string
    {
        $parts = explode('/', str_replace('\\', '/', $relative));
        $stack = [];
        foreach ($parts as $p) {
            if ($p === '' || $p === '.') {
                continue;
            }
            if ($p === '..') {
                return $rootReal . DIRECTORY_SEPARATOR . '__INVALID__';
            }
            $stack[] = $p;
        }
        return $rootReal . DIRECTORY_SEPARATOR . implode(DIRECTORY_SEPARATOR, $stack);
    }
}
