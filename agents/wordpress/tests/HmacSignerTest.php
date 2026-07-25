<?php

declare(strict_types=1);

namespace Leavs\Agent\Tests;

use Leavs\Agent\Transport\HmacSigner;
use PHPUnit\Framework\TestCase;

final class HmacSignerTest extends TestCase
{
    public function testCanonicalAndSignStable(): void
    {
        $c = HmacSigner::canonical(
            'get',
            'agent/v1/jobs/next',
            '',
            '1710000000',
            'nonce1',
            '00000000-0000-4000-8000-000000000001',
        );
        self::assertStringStartsWith("GET\n/agent/v1/jobs/next\n", $c);
        $sig = HmacSigner::sign($c, 'secret');
        self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $sig);
        self::assertSame($sig, HmacSigner::sign($c, 'secret'));
    }
}
