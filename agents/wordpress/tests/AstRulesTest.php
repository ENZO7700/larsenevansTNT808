<?php

declare(strict_types=1);

namespace Leavs\Agent\Tests;

use Leavs\Agent\Scanner\AstRules;
use PHPUnit\Framework\TestCase;

final class AstRulesTest extends TestCase
{
    private AstRules $rules;

    protected function setUp(): void
    {
        $this->rules = new AstRules();
    }

    public function testCleanPluginNoCriticalRules(): void
    {
        $path = dirname(__DIR__) . '/tests/fixtures/clean-plugin/clean-plugin.php';
        $findings = $this->rules->analyzeFile($path, 'clean-plugin.php');
        $rules = $this->ruleIds($findings);
        self::assertNotContains('php.direct-eval', $rules);
        self::assertNotContains('php.critical-sink-superglobal', $rules);
    }

    public function testDirectEval(): void
    {
        $path = dirname(__DIR__) . '/tests/fixtures/suspect/direct-eval.php';
        $rules = $this->ruleIds($this->rules->analyzeFile($path, 'direct-eval.php'));
        self::assertContains('php.direct-eval', $rules);
    }

    public function testObfuscatedEval(): void
    {
        $path = dirname(__DIR__) . '/tests/fixtures/suspect/obfuscated-eval.php';
        $rules = $this->ruleIds($this->rules->analyzeFile($path, 'obfuscated-eval.php'));
        self::assertContains('php.direct-eval', $rules);
        self::assertContains('php.obfuscated-eval-chain', $rules);
    }

    public function testDynamicCall(): void
    {
        $path = dirname(__DIR__) . '/tests/fixtures/suspect/dynamic-call.php';
        $rules = $this->ruleIds($this->rules->analyzeFile($path, 'dynamic-call.php'));
        self::assertContains('php.dynamic-call-superglobal', $rules);
    }

    public function testCriticalSink(): void
    {
        $path = dirname(__DIR__) . '/tests/fixtures/suspect/critical-sink.php';
        $rules = $this->ruleIds($this->rules->analyzeFile($path, 'critical-sink.php'));
        self::assertContains('php.critical-sink-superglobal', $rules);
    }

    public function testMalformed(): void
    {
        $path = dirname(__DIR__) . '/tests/fixtures/suspect/malformed.php';
        $rules = $this->ruleIds($this->rules->analyzeFile($path, 'malformed.php'));
        self::assertContains('php.parse-error', $rules);
    }

    public function testRedactsSecretsInSnippet(): void
    {
        $path = dirname(__DIR__) . '/tests/fixtures/suspect/secret-snippet.php';
        $findings = $this->rules->analyzeFile($path, 'secret-snippet.php');
        $snippets = [];
        foreach ($findings as $f) {
            foreach ($f['evidence'] as $e) {
                if (!empty($e['snippet'])) {
                    $snippets[] = $e['snippet'];
                }
            }
        }
        $joined = implode("\n", $snippets);
        self::assertStringNotContainsString('abcdefghijklmnopqr', $joined);
        self::assertStringNotContainsString('super-secret-value-here-xyz', $joined);
    }

    /** @param list<array<string,mixed>> $findings @return list<string> */
    private function ruleIds(array $findings): array
    {
        $ids = [];
        foreach ($findings as $f) {
            foreach ($f['evidence'] as $e) {
                if (!empty($e['ruleId'])) {
                    $ids[] = $e['ruleId'];
                }
            }
        }
        return $ids;
    }
}
