<?php

declare(strict_types=1);

namespace Leavs\Agent\Tests;

use Leavs\Agent\Scanner\ChecksumVerifier;
use PHPUnit\Framework\TestCase;

final class ChecksumVerifierTest extends TestCase
{
    public function testUnavailableWhenEmpty(): void
    {
        $v = new ChecksumVerifier();
        $r = $v->verify(sys_get_temp_dir(), []);
        self::assertSame('unavailable', $r['integrityStatus']);
    }

    public function testMismatchAndMissing(): void
    {
        $tmp = sys_get_temp_dir() . '/leavs-cksum-' . bin2hex(random_bytes(4));
        mkdir($tmp);
        file_put_contents($tmp . '/a.php', '<?php echo 1;');
        $md5 = md5_file($tmp . '/a.php');
        self::assertIsString($md5);

        $v = new ChecksumVerifier();
        $ok = $v->verify($tmp, ['a.php' => $md5]);
        self::assertSame('verified', $ok['integrityStatus']);
        self::assertCount(0, $ok['findings']);

        $bad = $v->verify($tmp, [
            'a.php' => str_repeat('0', 32),
            'missing.php' => str_repeat('1', 32),
            '../escape.php' => str_repeat('2', 32),
        ]);
        $kinds = array_column($bad['findings'], 'kind');
        self::assertContains('mismatch', $kinds);
        self::assertContains('missing', $kinds);
        self::assertContains('invalid_checksum_path', $kinds);

        @unlink($tmp . '/a.php');
        @rmdir($tmp);
    }
}
