<?php

use App\Models\User;
use App\TradingDemo;
use Database\Seeders\TradingDemoSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Testing\AssertableInertia as Assert;

function demoOrderPayload(): array
{
    $sessionId = DB::table('simulation_sessions')->where('user_id', TradingDemo::userId())->value('id');

    return [
        'session_id' => $sessionId,
        'client_order_id' => '60b4ad58-d0bb-4283-b34d-b3425c1eaa80',
        'pair' => 'BTCEUR',
        'timeframe' => '1h',
        'side' => 'buy',
        'amount' => '120.00',
        'replay_time' => 1_722_812_400,
    ];
}

function orderCandle(int $openTime, string $close, int $interval = 3_600_000): array
{
    return [$openTime, $close, $close, $close, $close, '1.0', $openTime + $interval - 1, '50000', 1, '1.0', '50000', '0'];
}

beforeEach(function () {
    $this->app->instance('env', 'local');
    $this->seed(TradingDemoSeeder::class);
    $this->withSession([
        TradingDemo::SESSION_KEY => TradingDemo::userId(),
        '_token' => 'order-test-token',
    ])->withHeader('X-CSRF-TOKEN', 'order-test-token');
    Http::preventStrayRequests();
});

test('buys and sells at the last completed candle and stores the changes together', function () {
    $this->withoutVite()->freezeTime();
    Inertia::disableSsr();

    $buyCandle = [1_722_808_800_000, '59000.00', '61000.00', '58000.00', '60000.00', '1.0', 1_722_812_399_999, '50000', 1, '1.0', '50000', '0'];

    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?symbol=BTCEUR&interval=1h&limit=1&startTime=1722808800000&endTime=1722812399999' => Http::response([$buyCandle]),
        'https://data-api.binance.vision/api/v3/klines?symbol=BTCEUR&interval=1h&limit=1&startTime=1722812400000&endTime=1722815999999' => Http::response([orderCandle(1_722_812_400_000, '62000.00000000')]),
    ]);
    $payload = demoOrderPayload();
    $url = route('market.replay-orders.store');

    $this->postJson($url, [...$payload, 'price_eur' => '1.00'])
        ->assertOk()
        ->assertJsonPath('order.quantity', '0.002000000000')
        ->assertJsonPath('order.price_eur', '60000.000000000000')
        ->assertJsonPath('order.total_eur', '120.00')
        ->assertJsonPath('account.cashBalanceEur', '9880.00')
        ->assertJsonPath('account.heldQuantity', '0.002000000000')
        ->assertJsonPath('account.orders.0.side', 'buy');
    $this->assertDatabaseHas('simulation_sessions', ['id' => $payload['session_id'], 'cash_balance_eur' => '9880.00']);
    $this->assertDatabaseHas('holdings', ['simulation_session_id' => $payload['session_id'], 'symbol' => 'BTCEUR', 'quantity' => '0.002000000000']);
    $this->assertDatabaseHas('orders', [
        'simulation_session_id' => $payload['session_id'],
        'client_order_id' => $payload['client_order_id'],
        'side' => 'buy',
        'quantity' => '0.002000000000',
        'price_eur' => '60000.000000000000',
        'total_eur' => '120.00',
        'market_at' => '2024-08-04 23:00:00',
    ]);

    $sale = [
        ...$payload,
        'client_order_id' => 'dcca8243-c7bf-47ad-a51d-a657c661d073',
        'side' => 'sell',
        'amount' => '62.00',
        'replay_time' => 1_722_817_800,
    ];

    $account = $this->postJson($url, $sale)
        ->assertOk()
        ->assertJsonPath('order.quantity', '0.001000000000')
        ->assertJsonPath('order.price_eur', '62000.000000000000')
        ->assertJsonPath('order.total_eur', '62.00')
        ->assertJsonPath('account.cashBalanceEur', '9942.00')
        ->assertJsonPath('account.heldQuantity', '0.001000000000')
        ->assertJsonCount(2, 'account.orders')
        ->assertJsonPath('account.orders.0.side', 'sell')
        ->assertJsonPath('account.orders.0.marketAt', '2024-08-05T00:00:00+00:00')
        ->assertJsonPath('account.orders.0.quantity', '0.001000000000')
        ->assertJsonPath('account.orders.0.totalEur', '62.00')
        ->assertJsonPath('account.orders.1.side', 'buy')
        ->json('account');

    $this->get(route('market.history', ['pair' => 'BTCEUR']))
        ->assertInertia(fn (Assert $page) => $page->where('replayAccount', $account));

    $this->get(route('market.history', ['pair' => 'ETHEUR']))
        ->assertInertia(fn (Assert $page) => $page
            ->where('replayAccount.cashBalanceEur', '9942.00')
            ->where('replayAccount.heldQuantity', '0.000000000000')
            ->where('replayAccount.orders', $account['orders']));

    $this->assertDatabaseHas('holdings', ['simulation_session_id' => $payload['session_id'], 'symbol' => 'BTCEUR', 'quantity' => '0.001']);
    $this->assertDatabaseHas('orders', [
        'simulation_session_id' => $payload['session_id'],
        'client_order_id' => $sale['client_order_id'],
        'side' => 'sell',
        'quantity' => '0.001000000000',
        'price_eur' => '62000.000000000000',
        'total_eur' => '62.00',
        'market_at' => '2024-08-05 00:00:00',
    ]);
    $this->assertDatabaseHas('simulation_sessions', ['id' => $payload['session_id'], 'cash_balance_eur' => '9942.00']);
    $this->assertDatabaseCount('orders', 2);
    Http::assertSentCount(2);
});

test('truncates the coin amount and returns the same order when a request is retried', function () {
    Http::fake(['*' => Http::response([orderCandle(1_722_808_800_000, '60000.00000000')])]);
    $url = route('market.replay-orders.store');
    $payload = [...demoOrderPayload(), 'amount' => '1'];

    $first = $this->postJson($url, $payload)
        ->assertOk()
        ->assertJsonPath('order.quantity', '0.000016666666')
        ->assertJsonPath('order.total_eur', '1.00');

    $this->postJson($url, $payload)->assertOk()->assertExactJson($first->json());

    $this->assertDatabaseCount('orders', 1);
    $this->assertDatabaseHas('simulation_sessions', ['id' => $payload['session_id'], 'cash_balance_eur' => '9999.00']);
    Http::assertSentCount(1);
});

test('rejects orders above the available balance or holdings without changing the round', function (string $side, string $amount, string $message) {
    Http::fake(['*' => Http::response([orderCandle(1_722_808_800_000, '60000.00000000')])]);
    $payload = [...demoOrderPayload(), 'side' => $side, 'amount' => $amount];

    $this->postJson(route('market.replay-orders.store'), $payload)
        ->assertUnprocessable()
        ->assertJsonPath('errors.amount.0', $message);

    $this->assertDatabaseEmpty('holdings');
    $this->assertDatabaseEmpty('orders');
    $this->assertDatabaseHas('simulation_sessions', ['id' => $payload['session_id'], 'cash_balance_eur' => '10000.00']);
})->with([
    'too little cash' => ['buy', '10000.01', 'Je hebt te weinig eurosaldo voor deze kooporder.'],
    'too few coins' => ['sell', '1.00', 'Je hebt te weinig coins voor deze verkooporder.'],
]);

test('returns 422 for oversized orders and preserves an existing trade', function (string $side, string $amount, string $message) {
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?symbol=BTCEUR&interval=1h&limit=1&startTime=1722808800000&endTime=1722812399999' => Http::response([orderCandle(1_722_808_800_000, '60000.00000000')]),
    ]);
    $purchase = demoOrderPayload();
    $url = route('market.replay-orders.store');
    $this->postJson($url, $purchase)->assertOk();

    $this->postJson($url, [
        ...$purchase,
        'client_order_id' => '50aa1413-21be-4125-8e17-ab2d712494cf',
        'side' => $side,
        'amount' => $amount,
    ])->assertUnprocessable()->assertJsonPath('errors.amount.0', $message);

    $this->assertDatabaseHas('simulation_sessions', ['id' => $purchase['session_id'], 'cash_balance_eur' => '9880.00']);
    $this->assertDatabaseCount('holdings', 1);
    $this->assertDatabaseHas('holdings', ['simulation_session_id' => $purchase['session_id'], 'symbol' => 'BTCEUR', 'quantity' => '0.002000000000']);
    $this->assertDatabaseCount('orders', 1);
    $this->assertDatabaseHas('orders', [
        'simulation_session_id' => $purchase['session_id'],
        'client_order_id' => $purchase['client_order_id'],
        'side' => 'buy',
        'quantity' => '0.002000000000',
        'price_eur' => '60000.000000000000',
        'total_eur' => '120.00',
        'market_at' => '2024-08-04 23:00:00',
    ]);
    Http::assertSentCount(2);
})->with([
    'one cent above the remaining cash' => ['buy', '9880.01', 'Je hebt te weinig eurosaldo voor deze kooporder.'],
    'one cent above the value of the remaining coins' => ['sell', '120.01', 'Je hebt te weinig coins voor deze verkooporder.'],
]);

test('rejects invalid amounts and times before looking up the historical price', function (string $field, string|int $value) {
    Http::fake();

    $this->postJson(route('market.replay-orders.store'), [...demoOrderPayload(), $field => $value])
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);

    Http::assertNothingSent();
    $this->assertDatabaseEmpty('orders');
})->with([
    'too many decimals' => ['amount', '1.001'],
    'zero amount' => ['amount', '0.00'],
    'first candle is still open' => ['replay_time', 1_722_812_399],
    'after the replay period' => ['replay_time', 1_722_895_201],
]);

test('rejects a round owned by a different user even when the demo is active', function () {
    Http::fake();
    $payload = demoOrderPayload();
    $otherUser = User::factory()->create();
    DB::table('simulation_sessions')->where('id', $payload['session_id'])->update(['user_id' => $otherUser->id]);

    $this->seed(TradingDemoSeeder::class);
    $this->postJson(route('market.replay-orders.store'), $payload)->assertNotFound();

    Http::assertNothingSent();
    $this->assertDatabaseEmpty('orders');
});

test('keeps the round unchanged when Binance is unavailable', function () {
    Http::fake(['*' => Http::failedConnection()]);
    $payload = demoOrderPayload();

    $this->postJson(route('market.replay-orders.store'), $payload)->assertServiceUnavailable();

    $this->assertDatabaseEmpty('holdings');
    $this->assertDatabaseEmpty('orders');
    $this->assertDatabaseHas('simulation_sessions', ['id' => $payload['session_id'], 'cash_balance_eur' => '10000.00']);
});

test('shows only the ten most recent orders from the active round', function () {
    $this->withoutVite();
    Inertia::disableSsr();

    $activeId = demoOrderPayload()['session_id'];
    $activeRound = (array) DB::table('simulation_sessions')->find($activeId);
    unset($activeRound['id']);
    $previousId = DB::table('simulation_sessions')->insertGetId([
        ...$activeRound, 'closed_at' => '2026-12-07 10:00:00',
    ]);

    $order = [
        'simulation_session_id' => $activeId,
        'symbol' => 'BTCEUR',
        'timeframe' => '1h',
        'side' => 'buy',
        'quantity' => '0.001000000000',
        'price_eur' => '60000.000000000000',
        'total_eur' => '60.00',
        'market_at' => '2024-08-04 23:00:00',
        'executed_at' => '2026-12-08 10:00:00',
    ];

    $activeOrders = [];
    for ($index = 0; $index < 11; $index++) {
        $activeOrders[] = DB::table('orders')->insertGetId([
            ...$order, 'client_order_id' => (string) Str::uuid(),
        ]);
    }

    DB::table('orders')->insert([
        ...$order,
        'simulation_session_id' => $previousId,
        'client_order_id' => (string) Str::uuid(),
        'executed_at' => '2026-12-08 11:00:00',
    ]);

    $this->get(route('market.history'))->assertInertia(fn (Assert $page) => $page
        ->where('replaySessionId', $activeId)
        ->has('replayAccount.orders', 10)
        ->where('replayAccount.orders.0.id', $activeOrders[10])
        ->where('replayAccount.orders.9.id', $activeOrders[1]));
});
