<?php

declare(strict_types=1);

namespace Leavs\Agent\Scanner;

/**
 * Orchestrates read-only local scan. No HTTP, no code execution.
 */
final class LocalScanner
{
    public function __construct(
        private readonly ManifestBuilder $manifest = new ManifestBuilder(),
        private readonly ChecksumVerifier $checksums = new ChecksumVerifier(),
        private readonly WordPressCoreChecksumProvider $coreProvider = new WordPressCoreChecksumProvider(),
        private readonly AstRules $ast = new AstRules(),
    ) {
    }

    /**
     * @return array<string, mixed>
     */
    public function scan(string $root, string $profile = 'standard'): array
    {
        if ($profile !== 'standard' && $profile !== 'quick' && $profile !== 'deep') {
            $profile = 'standard';
        }

        $wpVersion = function_exists('get_bloginfo') ? (string) get_bloginfo('version') : null;
        $locale = function_exists('get_locale') ? (string) get_locale() : 'en_US';

        $manifest = $this->manifest->build($root);
        $core = $this->coreProvider->load($wpVersion, $locale);
        $integrity = $this->checksums->verify($root, $core['checksums']);

        $findings = [];

        // Integrity findings as evidence (not automatic malware)
        foreach ($integrity['findings'] as $f) {
            $findings[] = [
                'clientFindingKey' => 'integrity:' . $f['kind'] . ':' . $f['relativePath'],
                'relativePath' => $f['relativePath'],
                'category' => 'integrity',
                'suggestedVerdict' => 'suspicious',
                'score' => $f['kind'] === 'mismatch' ? 70 : 50,
                'sha256' => $f['actual'] ?? null,
                'evidence' => [[
                    'kind' => 'checksum_integrity',
                    'ruleId' => 'integrity.' . $f['kind'],
                    'ruleVersion' => '1.0.0',
                    'status' => 'verified',
                    'message' => 'Core integrity issue: ' . $f['kind'],
                    'metadata' => $f,
                ]],
            ];
        }

        $entryMap = [];
        foreach ($manifest['entries'] as $e) {
            $entryMap[$e['path']] = $e;
            if (!empty($e['unsafe'])) {
                $findings[] = [
                    'clientFindingKey' => 'php.unsafe-path:' . $e['path'],
                    'relativePath' => $e['path'],
                    'sha256' => $e['sha256'],
                    'category' => 'path_safety',
                    'suggestedVerdict' => 'informational',
                    'score' => 40,
                    'evidence' => [[
                        'kind' => 'path',
                        'ruleId' => 'php.unsafe-path',
                        'ruleVersion' => AstRules::RULE_VERSION,
                        'status' => 'verified',
                        'message' => 'Path containment or file type changed after traversal',
                    ]],
                ];
            }
        }

        // AST on PHP files
        $phpLimit = $profile === 'quick' ? 500 : ($profile === 'deep' ? 50_000 : 10_000);
        $phpCount = 0;
        foreach ($manifest['entries'] as $e) {
            if (!str_ends_with(strtolower($e['path']), '.php')) {
                continue;
            }
            $phpCount++;
            if ($phpCount > $phpLimit) {
                break;
            }
            $full = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $e['path']);
            if (!is_file($full)) {
                continue;
            }
            $astFindings = $this->ast->analyzeFile($full, $e['path'], $e['sha256']);
            foreach ($astFindings as $af) {
                $af['sha256'] = $e['sha256'];
                $af['fileSize'] = $e['size'];
                $af['mtimeMs'] = ($e['mtime'] ?? 0) * 1000;
                $findings[] = $af;
            }

            // PHP in uploads is a serious anomaly signal (not auto 99% malware)
            if (str_starts_with($e['path'], 'wp-content/uploads/') || str_contains($e['path'], '/uploads/')) {
                $findings[] = [
                    'clientFindingKey' => 'anomaly.php-in-uploads:' . $e['path'],
                    'relativePath' => $e['path'],
                    'sha256' => $e['sha256'],
                    'fileSize' => $e['size'],
                    'category' => 'anomaly',
                    'suggestedVerdict' => 'high_risk',
                    'score' => 80,
                    'evidence' => [[
                        'kind' => 'location_anomaly',
                        'ruleId' => 'anomaly.php-in-uploads',
                        'ruleVersion' => '1.0.0',
                        'status' => 'verified',
                        'message' => 'PHP file located under uploads — serious anomaly, not automatic malware verdict',
                    ]],
                ];
            }
        }

        return [
            'reportVersion' => '1.0',
            'profile' => $profile,
            'wordpressVersion' => $wpVersion,
            'locale' => $locale,
            'rootFingerprint' => $manifest['rootFingerprint'],
            'manifest' => [
                'entryCount' => $manifest['entryCount'],
                'fileCount' => $manifest['fileCount'],
                'skippedCount' => $manifest['skippedCount'],
                'digest' => $manifest['digest'],
            ],
            'checksumSource' => $core['source'],
            'integrityStatus' => $integrity['integrityStatus'],
            'integrityFindings' => $integrity['findings'],
            'findings' => $findings,
            'generatedAt' => gmdate('c'),
            'skipped' => $manifest['skipped'],
        ];
    }
}
