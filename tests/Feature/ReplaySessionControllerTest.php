<?php

use App\Models\User;
use App\TradingDemo;
use Database\Seeders\TradingDemoSeeder;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->app->instance('env', 'local');
    $this->seed(TradingDemoSeeder::class);
    $this->withSession([
        TradingDemo::SESSION_KEY => TradingDemo::userId(),
        '_token' => 'restart-test-token',
    ])->withHeader('X-CSRF-TOKEN', 'restart-test-token');
});

test('starts the same period with a fresh account and preserves the previous round', function () {
    $this->withoutVite()->freezeTime();
    Inertia::disableSsr();

    $oldId = TradingDemo::openSessionId(TradingDemo::userId());
    DB::table('simulation_sessions')->where('id', $oldId)->update(['cash_balance_eur' => '9880.00']);
    $holding = ['simulation_session_id' => $oldId, 'symbol' => 'BTCEUR', 'quantity' => '0.002'];
    DB::table('holdings')->insert([
        ...$holding,
        'created_at' => now('UTC'),
        'updated_at' => now('UTC'),
    ]);
    $order = [
        'simulation_session_id' => $oldId,
        'client_order_id' => '60b4ad58-d0bb-4283-b34d-b3425c1eaa80',
        'symbol' => 'BTCEUR',
        'timeframe' => '1h',
        'side' => 'buy',
        'quantity' => '0.002',
        'price_eur' => '60000',
        'total_eur' => '120.00',
        'market_at' => '2024-08-04 23:00:00',
        'executed_at' => now('UTC'),
    ];
    DB::table('orders')->insert($order);
    $selection = ['pair' => 'BTCEUR', 'timeframe' => '30m'];

    $this->post(route('market.replay-sessions.store'), ['session_id' => $oldId, ...$selection])
        ->assertStatus(303)
        ->assertRedirectToRoute('market.history', $selection);

    $newId = TradingDemo::openSessionId(TradingDemo::userId());
    expect($newId)->not->toBe($oldId);
    $this->assertDatabaseCount('simulation_sessions', 2);
    $this->assertDatabaseHas('simulation_sessions', [
        'id' => $oldId,
        'cash_balance_eur' => '9880.00',
        'closed_at' => now('UTC')->toDateTimeString(),
    ]);
    $this->assertDatabaseHas('simulation_sessions', [
        'id' => $newId,
        'starting_balance_eur' => '10000.00',
        'cash_balance_eur' => '10000.00',
        'closed_at' => null,
        'market_start_at' => '2024-08-04 22:00:00',
        'market_end_at' => '2024-08-05 22:00:00',
    ]);
    $this->assertDatabaseCount('orders', 1);
    $this->assertDatabaseHas('orders', $order);
    $this->assertDatabaseCount('holdings', 1);
    $this->assertDatabaseHas('holdings', $holding);

    $this->get(route('market.history', $selection))
        ->assertInertia(fn (Assert $page) => $page
            ->where('replaySessionId', $newId)
            ->where('selectedTimeframe', '30m')
            ->where('replayAccount.cashBalanceEur', '10000.00')
            ->where('replayAccount.heldQuantity', '0.000000000000')
            ->where('replayAccount.orders', [])
            ->where('candles', []));

    $this->postJson(route('market.replay-orders.store'), [
        'session_id' => $oldId,
        'client_order_id' => 'dcca8243-c7bf-47ad-a51d-a657c661d073',
        'pair' => 'BTCEUR',
        'timeframe' => '1h',
        'side' => 'buy',
        'amount' => '1.00',
        'replay_time' => 1_722_812_400,
    ])->assertUnprocessable()->assertJsonValidationErrors('session_id');
    $this->assertDatabaseCount('orders', 1);
});

test('keeps the active round when the same restart is submitted twice', function () {
    $userId = TradingDemo::userId();
    $url = route('market.replay-sessions.store');
    $payload = ['session_id' => TradingDemo::openSessionId($userId), 'pair' => 'ETHEUR', 'timeframe' => '5m'];
    $this->post($url, $payload)->assertStatus(303);
    $newId = TradingDemo::openSessionId($userId);

    $this->post($url, $payload)->assertRedirectToRoute('market.history', ['pair' => 'ETHEUR', 'timeframe' => '5m']);

    expect(TradingDemo::openSessionId($userId))->toBe($newId);
    $this->assertDatabaseCount('simulation_sessions', 2);
});

test('returns 404 when the local demo is inactive', function () {
    $payload = ['session_id' => TradingDemo::openSessionId(TradingDemo::userId()), 'pair' => 'BTCEUR', 'timeframe' => '1h'];
    $this->withSession([TradingDemo::SESSION_KEY => null]);

    $this->post(route('market.replay-sessions.store'), $payload)->assertNotFound();

    $this->assertDatabaseHas('simulation_sessions', ['id' => $payload['session_id'], 'closed_at' => null]);
    $this->assertDatabaseCount('simulation_sessions', 1);
});

test('returns 404 for a replay round owned by a different user', function () {
    $otherUser = User::factory()->create();
    TradingDemo::createSession($otherUser->id);
    $otherRound = TradingDemo::openSessionId($otherUser->id);

    $this->post(route('market.replay-sessions.store'), [
        'session_id' => $otherRound,
        'pair' => 'BTCEUR',
        'timeframe' => '1h',
    ])->assertNotFound();

    $this->assertDatabaseHas('simulation_sessions', ['id' => $otherRound, 'closed_at' => null]);
    $this->assertDatabaseCount('simulation_sessions', 2);
});

test('leaves the round open when the restart data is invalid', function () {
    $sessionId = TradingDemo::openSessionId(TradingDemo::userId());

    $this->postJson(route('market.replay-sessions.store'), ['pair' => 'BTCUSD', 'timeframe' => '15m'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['session_id', 'pair', 'timeframe']);

    $this->assertDatabaseHas('simulation_sessions', ['id' => $sessionId, 'closed_at' => null]);
    $this->assertDatabaseCount('simulation_sessions', 1);
});
