<?php

declare(strict_types=1);

namespace Leavs\Agent\Scanner;

/**
 * Read-only filesystem manifest. Never follows symlinks. Never executes code.
 */
final class ManifestBuilder
{
    public const DEFAULT_MAX_ENTRIES = 100_000;
    public const DEFAULT_MAX_FILE_BYTES = 52_428_800; // 50 MiB

    /**
     * @return array{
     *   rootFingerprint: string,
     *   entries: list<array<string,mixed>>,
     *   skipped: list<array<string,mixed>>,
     *   digest: string,
     *   fileCount: int,
     *   entryCount: int,
     *   skippedCount: int
     * }
     */
    public function build(
        string $root,
        int $maxEntries = self::DEFAULT_MAX_ENTRIES,
        int $maxFileBytes = self::DEFAULT_MAX_FILE_BYTES,
    ): array {
        $rootReal = realpath($root);
        if ($rootReal === false || !is_dir($rootReal)) {
            throw new \InvalidArgumentException('Scan root does not exist or is not a directory');
        }

        $entries = [];
        $skipped = [];
        $visited = 0;
        $stack = [$rootReal];

        while ($stack !== []) {
            $dir = array_pop($stack);
            if ($dir === null) {
                break;
            }
            $items = @scandir($dir);
            if ($items === false) {
                $skipped[] = [
                    'path' => $this->relative($rootReal, $dir),
                    'reason' => 'unreadable_dir',
                ];
                continue;
            }

            sort($items, SORT_STRING);
            foreach ($items as $name) {
                if ($name === '.' || $name === '..') {
                    continue;
                }
                $visited++;
                if ($visited > $maxEntries) {
                    $skipped[] = ['path' => '*', 'reason' => 'max_entries'];
                    break 2;
                }

                $full = $dir . DIRECTORY_SEPARATOR . $name;
                if (is_link($full)) {
                    $skipped[] = [
                        'path' => $this->relative($rootReal, $full),
                        'reason' => 'symlink',
                    ];
                    continue;
                }
                if (is_dir($full)) {
                    $stack[] = $full;
                    continue;
                }
                if (!is_file($full)) {
                    $skipped[] = [
                        'path' => $this->relative($rootReal, $full),
                        'reason' => 'special_file',
                    ];
                    continue;
                }

                $rel = $this->relative($rootReal, $full);
                $size = filesize($full);
                if ($size === false) {
                    $skipped[] = ['path' => $rel, 'reason' => 'unreadable'];
                    continue;
                }
                if ($size > $maxFileBytes) {
                    $skipped[] = ['path' => $rel, 'reason' => 'oversized', 'size' => $size];
                    continue;
                }

                $hash = @hash_file('sha256', $full);
                if ($hash === false) {
                    $skipped[] = ['path' => $rel, 'reason' => 'unreadable'];
                    continue;
                }

                // Revalidate containment after hashing (TOCTOU lite)
                $recheck = realpath($full);
                $unsafe = false;
                if ($recheck === false || is_link($full)) {
                    $unsafe = true;
                } elseif ($recheck !== $rootReal && !str_starts_with($recheck, $rootReal . DIRECTORY_SEPARATOR)) {
                    $unsafe = true;
                }

                $mtime = filemtime($full) ?: 0;
                $entries[] = [
                    'path' => $rel,
                    'type' => 'file',
                    'size' => $size,
                    'mtime' => $mtime,
                    'sha256' => $hash,
                    'unsafe' => $unsafe,
                ];
            }
        }

        usort($entries, static fn (array $a, array $b): int => strcmp($a['path'], $b['path']));
        $digestMaterial = '';
        foreach ($entries as $e) {
            $digestMaterial .= $e['path'] . '|' . $e['sha256'] . '|' . $e['size'] . "\n";
        }
        $digest = hash('sha256', $digestMaterial);
        $rootFingerprint = hash('sha256', $rootReal);

        return [
            'rootFingerprint' => $rootFingerprint,
            'entries' => $entries,
            'skipped' => $skipped,
            'digest' => $digest,
            'fileCount' => count($entries),
            'entryCount' => $visited,
            'skippedCount' => count($skipped),
        ];
    }

    private function relative(string $root, string $full): string
    {
        $root = rtrim(str_replace('\\', '/', $root), '/');
        $full = str_replace('\\', '/', $full);
        if (str_starts_with($full, $root . '/')) {
            return substr($full, strlen($root) + 1);
        }
        return $full;
    }
}
