<?php

declare(strict_types=1);

namespace Leavs\Agent\Tests;

use Leavs\Agent\Scanner\LocalScanner;
use PHPUnit\Framework\TestCase;

final class LocalScannerTest extends TestCase
{
    public function testScanFixtureTree(): void
    {
        $root = dirname(__DIR__) . '/tests/fixtures';
        $scanner = new LocalScanner();
        $report = $scanner->scan($root, 'standard');

        self::assertSame('1.0', $report['reportVersion']);
        self::assertSame('unavailable', $report['integrityStatus']); // no WP core checksums
        self::assertIsArray($report['findings']);
        self::assertGreaterThan(0, $report['manifest']['fileCount']);

        $ruleIds = [];
        foreach ($report['findings'] as $f) {
            foreach ($f['evidence'] as $e) {
                if (!empty($e['ruleId'])) {
                    $ruleIds[] = $e['ruleId'];
                }
            }
        }
        self::assertContains('php.direct-eval', $ruleIds);
        self::assertContains('php.critical-sink-superglobal', $ruleIds);
    }
}
