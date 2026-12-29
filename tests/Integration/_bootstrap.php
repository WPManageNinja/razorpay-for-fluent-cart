<?php

// Runs after WordPress and plugins are loaded by WPLoader.
\FluentCart\Database\DBMigrator::migrate();

// Reuse the Pro suite's fixture factories (Tests\Support\Factory\*).
foreach (glob(WP_PLUGIN_DIR . '/fluent-cart-pro/tests/codeception/Support/Factory/*.php') as $factoryFile) {
    require_once $factoryFile;
}
