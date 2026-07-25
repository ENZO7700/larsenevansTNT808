<?php

declare(strict_types=1);

namespace Leavs\Agent\Transport;

use Leavs\Agent\Quarantine\QuarantineService;
use Leavs\Agent\Scanner\LocalScanner;

final class JobRunner
{
    public function __construct(
        private readonly AgentClient $client,
        private readonly LocalScanner $scanner = new LocalScanner(),
        private readonly QuarantineService $quarantine = new QuarantineService(),
    ) {
    }

    public function pollAndRun(): void
    {
        $php = PHP_VERSION;
        $wp = function_exists('get_bloginfo') ? (string) get_bloginfo('version') : '';
        $siteUrl = function_exists('home_url') ? (string) home_url() : '';

        $res = $this->client->request('GET', '/agent/v1/jobs/next', '', [
            'agentVersion' => LEAVS_AGENT_VERSION ?? '1.0.0',
            'phpVersion' => $php,
            'wordpressVersion' => $wp,
            'siteUrl' => $siteUrl,
        ]);

        if ($res['status'] !== 200 || !is_array($res['json'])) {
            return;
        }

        $job = $res['json']['job'] ?? null;
        if (!is_array($job) || !isset($job['type'])) {
            return;
        }

        match ($job['type']) {
            'scan' => $this->runScan($job),
            'quarantine_apply' => $this->runQuarantineApply($job),
            'quarantine_restore' => $this->runQuarantineRestore($job),
            default => null,
        };
    }

    /** @param array<string, mixed> $job */
    private function runScan(array $job): void
    {
        $jobId = (string) ($job['jobId'] ?? '');
        if ($jobId === '' || !defined('ABSPATH')) {
            return;
        }

        $this->emitEvent($jobId, 'progress', 'scan_started', 'evt-start-' . $jobId);

        try {
            $report = $this->scanner->scan(ABSPATH, (string) ($job['profile'] ?? 'standard'));
            $this->emitEvent($jobId, 'manifest_complete', 'manifest digest ' . ($report['manifest']['digest'] ?? ''), 'evt-manifest-' . $jobId);

            $findings = $report['findings'] ?? [];
            $batchSize = 100;
            $chunks = array_chunk($findings, $batchSize);
            if ($chunks === []) {
                $this->postFindings($jobId, [], 'empty', true);
            } else {
                $i = 0;
                foreach ($chunks as $chunk) {
                    $i++;
                    $isFinal = $i === count($chunks);
                    $this->postFindings($jobId, $chunk, 'batch-' . $i, $isFinal);
                    $this->emitEvent($jobId, 'batch_complete', "batch {$i}", 'evt-batch-' . $jobId . '-' . $i);
                }
            }

            $this->emitEvent($jobId, 'completed', 'scan completed', 'evt-done-' . $jobId);
        } catch (\Throwable $e) {
            $this->emitEvent($jobId, 'failed', $e->getMessage(), 'evt-fail-' . $jobId);
        }
    }

    /**
     * @param list<array<string, mixed>> $findings
     */
    private function postFindings(string $jobId, array $findings, string $batchId, bool $isFinal): void
    {
        $payload = json_encode([
            'jobId' => $jobId,
            'batchId' => $batchId,
            'findings' => $findings,
            'isFinal' => $isFinal,
        ], JSON_THROW_ON_ERROR);
        $this->client->request('POST', '/agent/v1/findings/batch', $payload);
    }

    private function emitEvent(string $jobId, string $type, string $message, string $idem): void
    {
        $payload = json_encode([
            'eventType' => $type,
            'message' => $message,
            'occurredAt' => gmdate('c'),
            'idempotencyKey' => $idem,
        ], JSON_THROW_ON_ERROR);
        $this->client->request('POST', '/agent/v1/jobs/' . $jobId . '/events', $payload);
    }

    /** @param array<string, mixed> $job */
    private function runQuarantineApply(array $job): void
    {
        if (!defined('ABSPATH')) {
            return;
        }
        $result = $this->quarantine->apply(
            ABSPATH,
            (string) $job['relativePath'],
            (string) $job['expectedSha256'],
        );
        $payload = json_encode([
            'quarantineRecordId' => $job['quarantineRecordId'],
            'status' => $result['status'],
            'actualSha256' => $result['sha256'] ?? null,
            'quarantineToken' => $result['token'] ?? null,
            'message' => $result['message'] ?? null,
        ], JSON_THROW_ON_ERROR);
        $this->client->request('POST', '/agent/v1/quarantine/result', $payload);
    }

    /** @param array<string, mixed> $job */
    private function runQuarantineRestore(array $job): void
    {
        if (!defined('ABSPATH')) {
            return;
        }
        $result = $this->quarantine->restore(
            ABSPATH,
            (string) $job['relativePath'],
            (string) ($job['expectedQuarantineSha256'] ?? ''),
            (string) ($job['quarantineToken'] ?? ''),
            (string) ($job['onConflict'] ?? 'abort'),
        );
        $payload = json_encode([
            'quarantineRecordId' => $job['quarantineRecordId'],
            'status' => $result['status'],
            'message' => $result['message'] ?? null,
        ], JSON_THROW_ON_ERROR);
        $this->client->request('POST', '/agent/v1/quarantine/result', $payload);
    }
}
