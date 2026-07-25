<?php

declare(strict_types=1);

namespace Leavs\Agent\Scanner;

/**
 * Loads core checksums via WordPress get_core_checksums() when available.
 * Outside WP, returns empty (integrityStatus unavailable upstream).
 */
final class WordPressCoreChecksumProvider
{
    /**
     * @return array{source: string, checksums: array<string, string>}
     */
    public function load(?string $version = null, string $locale = 'en_US'): array
    {
        if (!function_exists('get_core_checksums')) {
            return ['source' => 'unavailable', 'checksums' => []];
        }
        if ($version === null && function_exists('get_bloginfo')) {
            $version = (string) get_bloginfo('version');
        }
        if ($version === null || $version === '') {
            return ['source' => 'unavailable', 'checksums' => []];
        }
        $checksums = get_core_checksums($version, $locale);
        if (!is_array($checksums) || $checksums === []) {
            return ['source' => 'unavailable', 'checksums' => []];
        }
        /** @var array<string, string> $checksums */
        return ['source' => 'wordpress_core', 'checksums' => $checksums];
    }
}
