<?php

namespace Tests\Integration;

use lucatume\WPBrowser\TestCase\WPTestCase;
use RazorpayFluentCart\Settings\RazorpaySettingsBase;
use RazorpayFluentCart\Webhook\RazorpayWebhook;

class RazorpayWebhookSignatureTest extends WPTestCase
{
    private const SECRET = 'whsec_test';

    private const EVENT_HOOK = 'fluent_cart/payments/razorpay/webhook_subscription_suite';

    private $webhook;

    private array $secrets = [];

    private int $handled = 0;

    protected function setUp(): void
    {
        parent::setUp();
        add_filter('razorpay_fc/razorpay_settings', function ($settings) {
            return array_merge($settings, $this->secrets);
        });
        add_action(self::EVENT_HOOK, function () {
            $this->handled++;
        });

        $this->webhook = new class extends RazorpayWebhook {
            public $body;

            public $signature;

            protected function getWebhookPayload()
            {
                return $this->body;
            }

            protected function getRazorpaySignatureHeader(): ?string
            {
                return $this->signature;
            }

            protected function sendResponse($statusCode = 200, $message = 'Success')
            {
                throw new \RuntimeException($message, $statusCode);
            }
        };
    }

    protected function tearDown(): void
    {
        remove_all_filters('razorpay_fc/razorpay_settings');
        remove_all_filters('razorpay_fc/by_pass_signature_verification');
        remove_all_actions(self::EVENT_HOOK);
        parent::tearDown();
    }

    /**
     * @dataProvider unusableSecrets
     */
    public function test_an_event_signed_with_an_empty_key_is_refused_without_a_saved_secret($secret): void
    {
        $this->saveSecrets($secret, $secret);

        $this->assertSame(401, $this->deliver(''));
        $this->assertSame(0, $this->handled);
    }

    public static function unusableSecrets(): array
    {
        return ['blank' => [''], 'null' => [null]];
    }

    public function test_a_secret_saved_only_for_the_other_mode_does_not_open_the_active_mode(): void
    {
        $this->saveSecrets('', self::SECRET);

        $this->assertSame(401, $this->deliver(''));
        $this->assertSame(401, $this->deliver(self::SECRET));
        $this->assertSame(0, $this->handled);
    }

    public function test_the_removed_bypass_filter_does_not_skip_verification(): void
    {
        $this->saveSecrets(self::SECRET, self::SECRET);
        add_filter('razorpay_fc/by_pass_signature_verification', '__return_true');

        $this->assertSame(401, $this->deliver('wrong'));
        $this->assertSame(0, $this->handled);
    }

    public function test_a_wrong_or_missing_signature_is_refused(): void
    {
        $this->saveSecrets(self::SECRET, self::SECRET);

        $this->assertSame(401, $this->deliver('wrong'));
        $this->assertSame(401, $this->deliver(null));
        $this->assertSame(0, $this->handled);
    }

    public function test_an_event_signed_with_the_saved_secret_is_processed(): void
    {
        $this->saveSecrets(self::SECRET, '');

        $this->assertSame(200, $this->deliver(self::SECRET));
        $this->assertSame(1, $this->handled);
    }

    private function saveSecrets($active, $other): void
    {
        $mode = (new RazorpaySettingsBase())->getMode() === 'test' ? 'test' : 'live';
        $this->secrets = [
            $mode . '_webhook_secret'                               => $active,
            ($mode === 'test' ? 'live' : 'test') . '_webhook_secret' => $other,
        ];
    }

    private function deliver(?string $key): int
    {
        $this->webhook->body = wp_json_encode(['event' => 'subscription.suite', 'payload' => []]);
        $this->webhook->signature = $key === null ? null : hash_hmac('sha256', $this->webhook->body, $key);

        try {
            $this->webhook->verifyAndProcess();
        } catch (\RuntimeException $e) {
            return $e->getCode();
        }

        $this->fail('The webhook sent no reply.');
    }
}
