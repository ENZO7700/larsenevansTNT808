<?php

declare(strict_types=1);

namespace Leavs\Agent\Tests;

use Leavs\Agent\Support\PathGuard;
use PHPUnit\Framework\TestCase;

final class PathGuardTest extends TestCase
{
    public function testAcceptsRelative(): void
    {
        self::assertTrue(PathGuard::isSafeRelative('wp-content/plugins/x.php'));
    }

    public function testRejectsTraversalAndAbsolute(): void
    {
        self::assertFalse(PathGuard::isSafeRelative('../etc/passwd'));
        self::assertFalse(PathGuard::isSafeRelative('/etc/passwd'));
        self::assertFalse(PathGuard::isSafeRelative("foo\0bar"));
        self::assertFalse(PathGuard::isSafeRelative('C:\\Windows\\system32'));
        self::assertFalse(PathGuard::isSafeRelative('a\\b'));
    }
}
