<?php

declare(strict_types=1);

namespace Leavs\Agent\Tests;

use Leavs\Agent\Quarantine\QuarantineService;
use PHPUnit\Framework\TestCase;

final class QuarantineServiceTest extends TestCase
{
    public function testApplyConflictOnHashDrift(): void
    {
        $base = sys_get_temp_dir() . '/leavs-q-' . bin2hex(random_bytes(4));
        $web = $base . '/web';
        mkdir($web, 0700, true);
        file_put_contents($web . '/evil.php', '<?php // a');
        $hash = hash_file('sha256', $web . '/evil.php');
        self::assertIsString($hash);

        // mutate after "approval"
        file_put_contents($web . '/evil.php', '<?php // b');

        $svc = new QuarantineService();
        $result = $svc->apply($web, 'evil.php', $hash);
        self::assertSame('conflict', $result['status']);

        @unlink($web . '/evil.php');
        @rmdir($web);
        @rmdir($base);
    }

    public function testApplyAndRestore(): void
    {
        $base = sys_get_temp_dir() . '/leavs-q2-' . bin2hex(random_bytes(4));
        $web = $base . '/web';
        mkdir($web, 0700, true);
        file_put_contents($web . '/evil.php', '<?php // quarantine-me');
        $hash = hash_file('sha256', $web . '/evil.php');
        self::assertIsString($hash);

        $svc = new QuarantineService();
        $applied = $svc->apply($web, 'evil.php', $hash);
        self::assertSame('applied', $applied['status']);
        self::assertFileDoesNotExist($web . '/evil.php');
        self::assertArrayHasKey('token', $applied);

        $restored = $svc->restore($web, 'evil.php', $hash, $applied['token']);
        self::assertSame('restored', $restored['status']);
        self::assertFileExists($web . '/evil.php');

        // cleanup quarantine
        $q = $base . '/.leavs-quarantine';
        if (is_dir($q)) {
            $this->rrmdir($q);
        }
        @unlink($web . '/evil.php');
        @rmdir($web);
        @rmdir($base);
    }

    private function rrmdir(string $dir): void
    {
        $items = scandir($dir) ?: [];
        foreach ($items as $item) {
            if ($item === '.' || $item === '..') {
                continue;
            }
            $path = $dir . '/' . $item;
            if (is_dir($path)) {
                $this->rrmdir($path);
            } else {
                @unlink($path);
            }
        }
        @rmdir($dir);
    }
}
