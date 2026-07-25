<?php

declare(strict_types=1);

namespace Leavs\Agent\Cli;

use Leavs\Agent\Scanner\LocalScanner;
use Leavs\Agent\Transport\AgentClient;
use Leavs\Agent\Quarantine\QuarantineService;

/**
 * WP-CLI commands. Quarantine requires signed server job or local admin context.
 */
final class Commands
{
    public static function register(): void
    {
        \WP_CLI::add_command('leavs', self::class);
    }

    /**
     * Pair agent with control plane.
     *
     * ## OPTIONS
     *
     * --code=<code>
     * : One-time pairing code
     *
     * [--url=<url>]
     * : Control plane base URL
     *
     * @when after_wp_load
     */
    public function pair(array $args, array $assoc_args): void
    {
        $code = $assoc_args['code'] ?? '';
        $url = $assoc_args['url'] ?? (defined('LEAVS_CONTROL_PLANE_URL') ? LEAVS_CONTROL_PLANE_URL : '');
        if ($code === '' || $url === '') {
            \WP_CLI::error('Provide --code and --url (or LEAVS_CONTROL_PLANE_URL)');
        }
        $client = new AgentClient(rtrim((string) $url, '/'), 'pending', 'pending');
        try {
            $result = $client->pair((string) $code, (string) $url);
        } catch (\Throwable $e) {
            \WP_CLI::error('Pairing failed');
        }

        $siteId = $result['siteId'] ?? '';
        $secret = $result['siteSecret'] ?? '';
        if ($siteId === '' || $secret === '') {
            \WP_CLI::error('Invalid pairing response');
        }

        // Prefer constants via env instruction; store in options as fallback
        update_option('leavs_site_id', $siteId, false);
        update_option('leavs_site_secret', $secret, false);
        update_option('leavs_control_plane_url', rtrim((string) $url, '/'), false);

        \WP_CLI::success("Paired site {$siteId}. Prefer moving secret to wp-config.php constants.");
        \WP_CLI::line('Define LEAVS_SITE_ID, LEAVS_SITE_SECRET, LEAVS_CONTROL_PLANE_URL and delete options when possible.');
    }

    /**
     * Scan subcommand group.
     *
     * @when after_wp_load
     */
    public function scan(array $args, array $assoc_args): void
    {
        $sub = $args[0] ?? 'start';
        if ($sub === 'start') {
            $profile = $assoc_args['profile'] ?? 'standard';
            if ($profile !== 'standard' && $profile !== 'quick' && $profile !== 'deep') {
                \WP_CLI::error('Unsupported profile');
            }
            $scanner = new LocalScanner();
            $report = $scanner->scan(ABSPATH, (string) $profile);
            \WP_CLI::print_value($report, ['format' => 'json']);
            return;
        }
        if ($sub === 'status') {
            $job = $assoc_args['job'] ?? '';
            \WP_CLI::print_value([
                'job' => $job,
                'note' => 'Remote status available via control plane dashboard',
            ], ['format' => $assoc_args['format'] ?? 'json']);
            return;
        }
        \WP_CLI::error('Unknown scan subcommand');
    }

    /**
     * Health / configuration doctor.
     *
     * @when after_wp_load
     */
    public function doctor(array $args, array $assoc_args): void
    {
        $client = AgentClient::fromWpConfig();
        $q = new QuarantineService();
        $info = [
            'agentVersion' => LEAVS_AGENT_VERSION,
            'phpVersion' => PHP_VERSION,
            'wordpressVersion' => get_bloginfo('version'),
            'paired' => $client !== null,
            'abspath' => ABSPATH,
            'quarantinePossible' => $this->canQuarantine(ABSPATH),
            'outboundOnly' => true,
            'remoteShell' => false,
        ];
        \WP_CLI::print_value($info, ['format' => 'json']);
    }

    /**
     * Quarantine apply (local admin or signed job context).
     *
     * @when after_wp_load
     */
    public function quarantine(array $args, array $assoc_args): void
    {
        $sub = $args[0] ?? '';
        if ($sub === 'apply') {
            \WP_CLI::error('Local absolute paths forbidden. Use signed server job or dashboard approval.');
        }
        if ($sub === 'restore') {
            \WP_CLI::error('Use signed server restore job from control plane.');
        }
        \WP_CLI::error('Usage: wp leavs quarantine apply|restore (via control plane job)');
    }

    private function canQuarantine(string $abspath): bool
    {
        $parent = dirname(rtrim($abspath, '/\\'));
        if ($parent === '' || $parent === '/' || $parent === $abspath) {
            return false;
        }
        return is_writable($parent);
    }
}
