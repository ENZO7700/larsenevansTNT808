<?php
/**
 * Plugin Name: LEAVS Agent
 * Description: Larsen Evans Remote Antivirus — outbound-only WordPress security agent. No remote shell.
 * Version: 1.0.0
 * Requires PHP: 8.2
 * Author: Larsen Evans
 * Text Domain: leavs-agent
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

define('LEAVS_AGENT_VERSION', '1.0.0');
define('LEAVS_AGENT_FILE', __FILE__);
define('LEAVS_AGENT_DIR', plugin_dir_path(__FILE__));

$autoload = LEAVS_AGENT_DIR . 'vendor/autoload.php';
if (is_readable($autoload)) {
    require_once $autoload;
}

// WP-CLI only surface for local ops; no public HTTP command endpoints.
if (defined('WP_CLI') && WP_CLI) {
    require_once LEAVS_AGENT_DIR . 'src/Cli/Commands.php';
    \Leavs\Agent\Cli\Commands::register();
}

// Optional: cron poll for jobs when paired (outbound only).
add_action('init', static function (): void {
    if (!wp_next_scheduled('leavs_agent_poll')) {
        wp_schedule_event(time() + 60, 'leavs_five_minutes', 'leavs_agent_poll');
    }
});

add_filter('cron_schedules', static function (array $schedules): array {
    $schedules['leavs_five_minutes'] = [
        'interval' => 300,
        'display' => 'Every five minutes (LEAVS)',
    ];
    return $schedules;
});

add_action('leavs_agent_poll', static function (): void {
    if (!class_exists(\Leavs\Agent\Transport\AgentClient::class)) {
        return;
    }
    try {
        $client = \Leavs\Agent\Transport\AgentClient::fromWpConfig();
        if ($client === null) {
            return;
        }
        $runner = new \Leavs\Agent\Transport\JobRunner($client);
        $runner->pollAndRun();
    } catch (Throwable $e) {
        // Never log secrets; message only.
        error_log('LEAVS agent poll error: ' . $e->getMessage());
    }
});
