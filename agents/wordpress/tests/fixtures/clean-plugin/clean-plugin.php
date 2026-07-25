<?php
/**
 * Plugin Name: Clean Fixture Plugin
 * Description: Inert clean plugin for LEAVS tests. Never malicious.
 */

if (!defined('ABSPATH')) {
    exit;
}

function leavs_fixture_clean_hello(): string
{
    return 'hello';
}

add_action('init', static function (): void {
    // benign
});
