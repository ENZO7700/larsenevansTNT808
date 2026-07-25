<?php

declare(strict_types=1);

namespace Leavs\Agent\Transport;

/**
 * Outbound HTTPS client with site-scoped HMAC. Never accepts inbound commands.
 */
final class AgentClient
{
    public function __construct(
        private readonly string $baseUrl,
        private readonly string $siteId,
        private readonly string $siteSecret,
        private readonly string $agentVersion = '1.0.0',
    ) {
    }

    public static function fromWpConfig(): ?self
    {
        $base = defined('LEAVS_CONTROL_PLANE_URL')
            ? (string) LEAVS_CONTROL_PLANE_URL
            : (string) (getenv('LEAVS_CONTROL_PLANE_URL') ?: '');
        $siteId = defined('LEAVS_SITE_ID')
            ? (string) LEAVS_SITE_ID
            : (string) (getenv('LEAVS_SITE_ID') ?: '');
        $secret = defined('LEAVS_SITE_SECRET')
            ? (string) LEAVS_SITE_SECRET
            : (string) (getenv('LEAVS_SITE_SECRET') ?: '');

        // Fallback options (weaker environments only)
        if (($base === '' || $siteId === '' || $secret === '') && function_exists('get_option')) {
            $base = $base !== '' ? $base : (string) get_option('leavs_control_plane_url', '');
            $siteId = $siteId !== '' ? $siteId : (string) get_option('leavs_site_id', '');
            $secret = $secret !== '' ? $secret : (string) get_option('leavs_site_secret', '');
        }

        if ($base === '' || $siteId === '' || $secret === '') {
            return null;
        }

        return new self(rtrim($base, '/'), $siteId, $secret, LEAVS_AGENT_VERSION ?? '1.0.0');
    }

    /**
     * @param array<string, string> $query
     * @return array{status: int, body: string, json: mixed}
     */
    public function request(string $method, string $path, ?string $body = null, array $query = []): array
    {
        $body = $body ?? '';
        $timestamp = (string) time();
        $nonce = bin2hex(random_bytes(16));
        $contentSha = HmacSigner::contentSha256($body);
        $canonical = HmacSigner::canonical($method, $path, $contentSha, $timestamp, $nonce, $this->siteId);
        $signature = HmacSigner::sign($canonical, $this->siteSecret);

        $url = $this->baseUrl . $path;
        if ($query !== []) {
            $url .= (str_contains($url, '?') ? '&' : '?') . http_build_query($query);
        }

        $headers = [
            'Content-Type: application/json',
            'X-LEAVS-Site-Id: ' . $this->siteId,
            'X-LEAVS-Timestamp: ' . $timestamp,
            'X-LEAVS-Nonce: ' . $nonce,
            'X-LEAVS-Signature: ' . $signature,
            'X-LEAVS-Content-Sha256: ' . $contentSha,
            'User-Agent: LEAVS-Agent/' . $this->agentVersion,
        ];

        if (function_exists('wp_remote_request')) {
            $response = wp_remote_request($url, [
                'method' => strtoupper($method),
                'headers' => [
                    'Content-Type' => 'application/json',
                    'X-LEAVS-Site-Id' => $this->siteId,
                    'X-LEAVS-Timestamp' => $timestamp,
                    'X-LEAVS-Nonce' => $nonce,
                    'X-LEAVS-Signature' => $signature,
                    'X-LEAVS-Content-Sha256' => $contentSha,
                    'User-Agent' => 'LEAVS-Agent/' . $this->agentVersion,
                ],
                'body' => $body === '' ? null : $body,
                'timeout' => 30,
            ]);
            if (is_wp_error($response)) {
                throw new \RuntimeException('Transport error');
            }
            $status = (int) wp_remote_retrieve_response_code($response);
            $respBody = (string) wp_remote_retrieve_body($response);
        } else {
            $ch = curl_init($url);
            if ($ch === false) {
                throw new \RuntimeException('curl init failed');
            }
            curl_setopt_array($ch, [
                CURLOPT_CUSTOMREQUEST => strtoupper($method),
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_HTTPHEADER => $headers,
                CURLOPT_POSTFIELDS => $body === '' ? null : $body,
                CURLOPT_TIMEOUT => 30,
            ]);
            $respBody = curl_exec($ch);
            $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($respBody === false) {
                throw new \RuntimeException('Transport error');
            }
        }

        $json = json_decode($respBody, true);
        return ['status' => $status, 'body' => $respBody, 'json' => $json];
    }

    public function pair(string $code, string $controlPlaneBaseUrl): array
    {
        $payload = json_encode([
            'code' => strtoupper($code),
            'agentVersion' => $this->agentVersion,
            'phpVersion' => PHP_VERSION,
            'wordpressVersion' => function_exists('get_bloginfo') ? get_bloginfo('version') : null,
            'siteUrl' => function_exists('home_url') ? home_url() : null,
        ], JSON_THROW_ON_ERROR);

        $url = rtrim($controlPlaneBaseUrl, '/') . '/agent/v1/pair';
        if (function_exists('wp_remote_post')) {
            $response = wp_remote_post($url, [
                'headers' => ['Content-Type' => 'application/json'],
                'body' => $payload,
                'timeout' => 30,
            ]);
            if (is_wp_error($response)) {
                throw new \RuntimeException('Pairing transport error');
            }
            $status = (int) wp_remote_retrieve_response_code($response);
            $body = (string) wp_remote_retrieve_body($response);
        } else {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
                CURLOPT_POSTFIELDS => $payload,
                CURLOPT_TIMEOUT => 30,
            ]);
            $body = (string) curl_exec($ch);
            $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
        }

        $json = json_decode($body, true);
        if ($status >= 400 || !is_array($json)) {
            throw new \RuntimeException('Pairing failed');
        }
        return $json;
    }

    public function getSiteId(): string
    {
        return $this->siteId;
    }
}
