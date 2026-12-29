<?php

namespace Tests\Integration;

use FluentCart\App\Models\OrderTransaction;
use lucatume\WPBrowser\TestCase\WPTestCase;
use RazorpayFluentCart\Webhook\RazorpayWebhook;
use Tests\Support\Factory\CustomerFactory;
use Tests\Support\Factory\OrderFactory;

class RazorpayWebhookReplyTest extends WPTestCase
{
    private const SECRET = 'whsec_test';

    private $webhook;

    protected function setUp(): void
    {
        parent::setUp();
        add_filter('razorpay_fc/razorpay_settings', function ($settings) {
            return array_merge($settings, [
                'test_webhook_secret' => self::SECRET,
                'live_webhook_secret' => self::SECRET,
            ]);
        });

        global $wp_filter;
        foreach (array_keys($wp_filter) as $hook) {
            if (strpos($hook, 'fluent_cart/payments/razorpay/webhook_') === 0) {
                remove_all_actions($hook);
            }
        }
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
        $this->webhook->init();
    }

    protected function tearDown(): void
    {
        remove_all_filters('razorpay_fc/razorpay_settings');
        parent::tearDown();
    }

    public function test_a_signed_event_without_a_handler_is_acknowledged(): void
    {
        $reply = $this->deliver(['event' => 'payment.dispute.created', 'payload' => []]);

        $this->assertSame([200, 'Webhook received but not handled'], $reply);
    }

    public function test_a_signed_body_without_an_event_is_acknowledged(): void
    {
        $reply = $this->deliver(['payload' => []]);

        $this->assertSame(200, $reply[0]);
    }

    public function test_a_payment_from_outside_fluentcart_is_acknowledged_and_writes_nothing(): void
    {
        $before = OrderTransaction::query()->count();

        $reply = $this->deliver($this->paymentEvent('payment.captured', 'pay_foreign', ['source' => 'payment_link']));

        $this->assertSame([200, 'Order not found in FluentCart'], $reply);
        $this->assertSame($before, OrderTransaction::query()->count());
    }

    public function test_a_bad_signature_is_refused_before_the_event_is_read(): void
    {
        $body = wp_json_encode(['event' => 'payment.dispute.created', 'payload' => []]);

        $this->assertSame(401, $this->deliverRaw($body, hash_hmac('sha256', $body, 'wrong'))[0]);
        $this->assertSame(401, $this->deliverRaw($body, null)[0]);
    }

    public function test_an_unmatched_payment_on_a_fluentcart_order_is_acknowledged(): void
    {
        list($order, $transaction) = $this->pendingOrder();

        foreach (['payment.authorized', 'payment.failed'] as $event) {
            $reply = $this->deliver($this->paymentEvent($event, 'pay_other', ['order_hash' => $order->uuid]));
            $this->assertSame([200, 'Transaction not found in FluentCart'], $reply, $event);
        }

        $this->assertSame('pending', OrderTransaction::query()->find($transaction->id)->status);
    }

    public function test_a_refund_for_an_unknown_payment_on_a_fluentcart_order_is_acknowledged(): void
    {
        list($order) = $this->pendingOrder();
        $before = OrderTransaction::query()->count();

        $reply = $this->deliver([
            'event'   => 'refund.processed',
            'payload' => [
                'payment' => ['entity' => ['id' => 'pay_other', 'notes' => ['order_hash' => $order->uuid]]],
                'refund'  => ['entity' => [
                    'id' => 'rfnd_other', 'payment_id' => 'pay_other', 'amount' => 1000,
                    'currency' => 'INR', 'status' => 'processed',
                ]],
            ],
        ]);

        $this->assertSame(200, $reply[0]);
        $this->assertSame($before, OrderTransaction::query()->count());
    }

    public function test_a_refund_without_notes_is_matched_by_its_payment(): void
    {
        list($order, $transaction) = $this->pendingOrder();
        $paymentId = 'pay_' . wp_generate_password(10, false);
        $refundId = 'rfnd_' . wp_generate_password(10, false);
        $transaction->update(['status' => 'succeeded', 'vendor_charge_id' => $paymentId]);

        $reply = $this->deliver([
            'event'   => 'refund.processed',
            'payload' => [
                'payment' => ['entity' => ['id' => $paymentId, 'notes' => []]],
                'refund'  => ['entity' => [
                    'id' => $refundId, 'payment_id' => $paymentId, 'amount' => 500,
                    'currency' => 'INR', 'status' => 'processed', 'notes' => [],
                ]],
            ],
        ]);

        $this->assertSame(200, $reply[0]);
        $refund = OrderTransaction::query()->where('vendor_charge_id', $refundId)->first();
        $this->assertNotNull($refund);
        $this->assertSame($order->id, (int) $refund->order_id);
    }

    public function test_a_refund_without_notes_for_an_authorized_payment_is_not_recorded(): void
    {
        list(, $transaction) = $this->pendingOrder();
        $paymentId = 'pay_' . wp_generate_password(10, false);
        $refundId = 'rfnd_' . wp_generate_password(10, false);
        $transaction->update(['status' => 'authorized', 'vendor_charge_id' => $paymentId]);

        $reply = $this->deliver([
            'event'   => 'refund.processed',
            'payload' => [
                'payment' => ['entity' => ['id' => $paymentId, 'notes' => []]],
                'refund'  => ['entity' => [
                    'id' => $refundId, 'payment_id' => $paymentId, 'amount' => 500,
                    'currency' => 'INR', 'status' => 'processed', 'notes' => [],
                ]],
            ],
        ]);

        $this->assertSame(200, $reply[0]);
        $this->assertNull(OrderTransaction::query()->where('vendor_charge_id', $refundId)->first());
    }

    public function test_a_refund_before_our_payment_is_confirmed_asks_razorpay_to_retry(): void
    {
        list($order, $transaction) = $this->pendingOrder();
        $transaction->update(['vendor_charge_id' => 'order_rzp']);
        $before = OrderTransaction::query()->count();

        $reply = $this->deliver([
            'event'   => 'refund.processed',
            'payload' => [
                'payment' => ['entity' => ['id' => 'pay_ours', 'notes' => [
                    'order_hash' => $order->uuid, 'transaction_hash' => $transaction->uuid,
                ]]],
                'refund'  => ['entity' => [
                    'id' => 'rfnd_ours', 'payment_id' => 'pay_ours', 'amount' => 1000,
                    'currency' => 'INR', 'status' => 'processed',
                ]],
            ],
        ]);

        $this->assertSame(503, $reply[0]);
        $this->assertSame($before, OrderTransaction::query()->count());
    }

    public function test_a_payment_held_by_another_confirmation_asks_razorpay_to_retry(): void
    {
        list($order, $transaction) = $this->pendingOrder();

        // GET_LOCK is per connection, so the holder needs its own.
        $holder = new \wpdb(DB_USER, DB_PASSWORD, DB_NAME, DB_HOST);
        $lockName = 'fc_razorpay_txn_' . $transaction->id;
        $this->assertSame('1', $holder->get_var($holder->prepare('SELECT GET_LOCK(%s, 0)', $lockName)));

        try {
            $reply = $this->deliver($this->paymentEvent('payment.captured', 'pay_ours', [
                'order_hash'       => $order->uuid,
                'transaction_hash' => $transaction->uuid,
            ]));
        } finally {
            $holder->query($holder->prepare('SELECT RELEASE_LOCK(%s)', $lockName));
            $holder->close();
        }

        $this->assertSame(503, $reply[0]);
        $this->assertSame('pending', OrderTransaction::query()->find($transaction->id)->status);
    }

    private function pendingOrder(): array
    {
        $customer = (new CustomerFactory())->create();
        $order = (new OrderFactory())->create([
            'customer_id' => $customer->id, 'payment_method' => 'razorpay', 'currency' => 'INR', 'total_amount' => 1000,
        ]);
        $transaction = OrderTransaction::query()->create([
            'order_id' => $order->id, 'uuid' => wp_generate_uuid4(), 'payment_method' => 'razorpay',
            'payment_mode' => 'test', 'status' => 'pending', 'transaction_type' => 'charge',
            'currency' => 'INR', 'total' => 1000,
        ]);

        return [$order, $transaction];
    }

    private function paymentEvent(string $event, string $paymentId, array $notes): array
    {
        return [
            'event'   => $event,
            'payload' => ['payment' => ['entity' => [
                'id' => $paymentId, 'amount' => 1000, 'currency' => 'INR', 'status' => 'captured',
                'method' => 'card', 'notes' => $notes,
            ]]],
        ];
    }

    private function deliver(array $event): array
    {
        $body = wp_json_encode($event);

        return $this->deliverRaw($body, hash_hmac('sha256', $body, self::SECRET));
    }

    private function deliverRaw(string $body, ?string $signature): array
    {
        $this->webhook->body = $body;
        $this->webhook->signature = $signature;

        try {
            $this->webhook->verifyAndProcess();
        } catch (\RuntimeException $reply) {
            return [$reply->getCode(), $reply->getMessage()];
        }

        $this->fail('The webhook returned without a reply.');
    }
}
