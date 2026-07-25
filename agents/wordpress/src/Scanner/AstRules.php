<?php

declare(strict_types=1);

namespace Leavs\Agent\Scanner;

use Leavs\Agent\Support\Redaction;
use PhpParser\Error;
use PhpParser\Node;
use PhpParser\NodeTraverser;
use PhpParser\NodeVisitorAbstract;
use PhpParser\ParserFactory;

/**
 * AST-based evidence signals. Never includes/executes scanned code.
 */
final class AstRules
{
    public const RULE_VERSION = '1.0.0';
    public const MAX_PHP_BYTES = 2_097_152; // 2 MiB

    /** @var list<string> */
    private const DECODERS = [
        'base64_decode',
        'gzinflate',
        'gzuncompress',
        'str_rot13',
        'rawurldecode',
        'urldecode',
    ];

    /** @var list<string> */
    private const SINKS = [
        'exec',
        'shell_exec',
        'system',
        'passthru',
        'proc_open',
        'popen',
        'pcntl_exec',
    ];

    /** @var list<string> */
    private const SUPERGLOBALS = [
        '_GET',
        '_POST',
        '_REQUEST',
        '_COOKIE',
        '_SERVER',
        '_FILES',
    ];

    /**
     * @return list<array<string, mixed>>
     */
    public function analyzeFile(string $absolutePath, string $relativePath, ?string $expectedSha256 = null): array
    {
        $findings = [];

        if ($expectedSha256 !== null) {
            $actual = @hash_file('sha256', $absolutePath);
            if ($actual === false) {
                $findings[] = $this->signal('php.file-changed', 'verified', $relativePath, 'Unable to re-hash file', null);
                return $findings;
            }
            if (!hash_equals(strtolower($expectedSha256), strtolower($actual))) {
                $findings[] = $this->signal(
                    'php.file-changed',
                    'verified',
                    $relativePath,
                    'Content no longer matches manifest SHA-256',
                    null,
                    ['previousSha256' => $expectedSha256, 'sha256' => $actual],
                );
            }
        }

        if (!is_readable($absolutePath)) {
            return $findings;
        }

        $size = filesize($absolutePath);
        if ($size === false || $size > self::MAX_PHP_BYTES) {
            return $findings;
        }

        $code = @file_get_contents($absolutePath);
        if ($code === false) {
            return $findings;
        }

        $parser = (new ParserFactory())->createForNewestSupportedVersion();
        try {
            $ast = $parser->parse($code);
        } catch (Error $e) {
            $findings[] = $this->signal(
                'php.parse-error',
                'verified',
                $relativePath,
                'Malformed PHP could not be parsed',
                Redaction::clipSnippet($e->getMessage()),
            );
            return $findings;
        }

        if ($ast === null) {
            return $findings;
        }

        $lines = preg_split("/\r\n|\n|\r/", $code) ?: [];
        $hits = [];

        $visitor = new class ($hits) extends NodeVisitorAbstract {
            /** @var list<array{rule: string, line: int, note: string}> */
            public array $hitsRef;

            /** @param list<array{rule: string, line: int, note: string}> $hits */
            public function __construct(array &$hits)
            {
                $this->hitsRef = &$hits;
            }

            public function enterNode(Node $node)
            {
                if ($node instanceof Node\Expr\Eval_) {
                    $this->hitsRef[] = [
                        'rule' => 'php.direct-eval',
                        'line' => $node->getStartLine(),
                        'note' => 'Direct runtime eval',
                    ];
                    if ($this->containsDecoderCall($node->expr)) {
                        $this->hitsRef[] = [
                            'rule' => 'php.obfuscated-eval-chain',
                            'line' => $node->getStartLine(),
                            'note' => 'eval receives data from a common decoder',
                        ];
                    }
                }

                if ($node instanceof Node\Expr\FuncCall && $node->name instanceof Node\Name) {
                    $fname = strtolower($node->name->toString());
                    if (in_array($fname, AstRules::sinkNames(), true)) {
                        foreach ($node->args as $arg) {
                            if ($this->usesSuperglobal($arg->value)) {
                                $this->hitsRef[] = [
                                    'rule' => 'php.critical-sink-superglobal',
                                    'line' => $node->getStartLine(),
                                    'note' => "Request data reaches OS command sink {$fname}",
                                ];
                                break;
                            }
                        }
                    }
                }

                // Dynamic call: $fn($_GET['x']) or $a($b) with superglobal
                if ($node instanceof Node\Expr\FuncCall && !($node->name instanceof Node\Name)) {
                    foreach ($node->args as $arg) {
                        if ($this->usesSuperglobal($arg->value)) {
                            $this->hitsRef[] = [
                                'rule' => 'php.dynamic-call-superglobal',
                                'line' => $node->getStartLine(),
                                'note' => 'Dynamic call consumes request superglobal data',
                            ];
                            break;
                        }
                    }
                    if ($this->usesSuperglobal($node->name instanceof Node\Expr ? $node->name : null)) {
                        $this->hitsRef[] = [
                            'rule' => 'php.dynamic-call-superglobal',
                            'line' => $node->getStartLine(),
                            'note' => 'Callable from request data',
                        ];
                    }
                }

                return null;
            }

            private function containsDecoderCall(Node $expr): bool
            {
                if ($expr instanceof Node\Expr\FuncCall && $expr->name instanceof Node\Name) {
                    $fname = strtolower($expr->name->toString());
                    if (in_array($fname, AstRules::decoderNames(), true)) {
                        return true;
                    }
                    foreach ($expr->args as $arg) {
                        if ($this->containsDecoderCall($arg->value)) {
                            return true;
                        }
                    }
                }
                if ($expr instanceof Node\Expr\BinaryOp) {
                    return $this->containsDecoderCall($expr->left) || $this->containsDecoderCall($expr->right);
                }
                return false;
            }

            private function usesSuperglobal(?Node $node): bool
            {
                if ($node === null) {
                    return false;
                }
                if ($node instanceof Node\Expr\ArrayDimFetch) {
                    return $this->usesSuperglobal($node->var) || $this->usesSuperglobal($node->dim);
                }
                if ($node instanceof Node\Expr\Variable && is_string($node->name)) {
                    return in_array($node->name, AstRules::superglobalNames(), true);
                }
                if ($node instanceof Node\Expr\FuncCall) {
                    foreach ($node->args as $arg) {
                        if ($this->usesSuperglobal($arg->value)) {
                            return true;
                        }
                    }
                }
                return false;
            }
        };

        $traverser = new NodeTraverser();
        $traverser->addVisitor($visitor);
        $traverser->traverse($ast);

        foreach ($visitor->hitsRef as $hit) {
            $lineIdx = max(0, $hit['line'] - 1);
            $snippet = $lines[$lineIdx] ?? '';
            $findings[] = $this->signal(
                $hit['rule'],
                'verified',
                $relativePath,
                $hit['note'],
                Redaction::clipSnippet($snippet),
            );
        }

        return $findings;
    }

    /** @return list<string> */
    public static function sinkNames(): array
    {
        return self::SINKS;
    }

    /** @return list<string> */
    public static function decoderNames(): array
    {
        return self::DECODERS;
    }

    /** @return list<string> */
    public static function superglobalNames(): array
    {
        return self::SUPERGLOBALS;
    }

    /**
     * @param array<string, mixed>|null $meta
     * @return array<string, mixed>
     */
    private function signal(
        string $ruleId,
        string $status,
        string $path,
        string $message,
        ?string $snippet,
        ?array $meta = null,
    ): array {
        return [
            'clientFindingKey' => $ruleId . ':' . $path . ':' . hash('sha256', $message . ($snippet ?? '')),
            'relativePath' => $path,
            'category' => 'php_ast',
            'suggestedVerdict' => match ($ruleId) {
                'php.critical-sink-superglobal' => 'high_risk',
                'php.direct-eval', 'php.obfuscated-eval-chain', 'php.dynamic-call-superglobal' => 'suspicious',
                'php.parse-error', 'php.file-changed', 'php.unsafe-path' => 'informational',
                default => 'suspicious',
            },
            'score' => match ($ruleId) {
                'php.critical-sink-superglobal' => 85,
                'php.obfuscated-eval-chain' => 75,
                'php.direct-eval' => 65,
                'php.dynamic-call-superglobal' => 70,
                'php.parse-error' => 25,
                'php.file-changed' => 40,
                default => 30,
            },
            'evidence' => [[
                'kind' => 'ast_rule',
                'ruleId' => $ruleId,
                'ruleVersion' => self::RULE_VERSION,
                'status' => $status,
                'message' => $message,
                'snippet' => $snippet,
                'metadata' => $meta,
            ]],
        ];
    }
}
