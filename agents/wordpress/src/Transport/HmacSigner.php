<?php

declare(strict_types=1);

namespace Leavs\Agent\Transport;

final class HmacSigner
{
    public static function contentSha256(string $body): string
    {
        if ($body === '') {
            return '';
        }
        return hash('sha256', $body);
    }

    public static function canonical(
        string $method,
        string $path,
        string $contentSha256,
        string $timestamp,
        string $nonce,
        string $siteId,
    ): string {
        $method = strtoupper($method);
        if (!str_starts_with($path, '/')) {
            $path = '/' . $path;
        }
        return implode("\n", [
            $method,
            $path,
            $contentSha256,
            $timestamp,
            $nonce,
            $siteId,
        ]);
    }

    public static function sign(string $canonical, string $secret): string
    {
        return hash_hmac('sha256', $canonical, $secret);
    }
}
