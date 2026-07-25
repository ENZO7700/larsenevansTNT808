# LEAVS WordPress Agent

Outbound-only PHP agent for WordPress. Read-only scanning, signed job polling, safe quarantine.

## Install

```bash
composer install
# symlink or copy this directory to wp-content/plugins/leavs-agent
```

## Pairing

From control plane: issue pairing code for a site.

```bash
wp leavs pair --code=ABC123 --url=https://leavs.example.com
```

Prefer defining in `wp-config.php`:

```php
define('LEAVS_CONTROL_PLANE_URL', 'https://leavs.example.com');
define('LEAVS_SITE_ID', '...');
define('LEAVS_SITE_SECRET', '...');
```

## CLI

```bash
wp leavs doctor
wp leavs scan start --profile=standard
wp leavs scan status --job=<uuid> --format=json
```

Quarantine is applied only via signed control-plane jobs after human approval.

## Tests

```bash
composer test
composer lint
```

Fixtures under `tests/fixtures` are inert and never included as plugins in production scans of this package alone.
