<?php

declare(strict_types=1);

namespace Leavs\Agent\Tests;

use Leavs\Agent\Scanner\ManifestBuilder;
use PHPUnit\Framework\TestCase;

final class ManifestBuilderTest extends TestCase
{
    public function testBuildsDeterministicManifest(): void
    {
        $root = dirname(__DIR__) . '/tests/fixtures/clean-plugin';
        $builder = new ManifestBuilder();
        $a = $builder->build($root);
        $b = $builder->build($root);

        self::assertSame($a['digest'], $b['digest']);
        self::assertGreaterThan(0, $a['fileCount']);
        self::assertNotSame($root, $a['rootFingerprint']);
        self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $a['digest']);
    }

    public function testSkipsSymlink(): void
    {
        $tmp = sys_get_temp_dir() . '/leavs-manifest-' . bin2hex(random_bytes(4));
        mkdir($tmp);
        file_put_contents($tmp . '/a.php', '<?php // a');
        $target = $tmp . '/a.php';
        $link = $tmp . '/link.php';
        if (function_exists('symlink')) {
            @symlink($target, $link);
        }
        $builder = new ManifestBuilder();
        $result = $builder->build($tmp);
        $paths = array_column($result['entries'], 'path');
        self::assertContains('a.php', $paths);
        self::assertNotContains('link.php', $paths);
        // cleanup
        @unlink($link);
        @unlink($target);
        @rmdir($tmp);
    }
}
