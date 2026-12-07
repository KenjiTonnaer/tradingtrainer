<?php

use App\Models\User;
use Database\Seeders\TradingDemoSeeder;
use Illuminate\Support\Facades\DB;

it('sets up the demo user with ten thousand euros and no holdings or orders', function () {
    $this->seed(TradingDemoSeeder::class);

    $user = User::query()->where('email', 'demo@tradingtrainer.test')->firstOrFail();

    $this->assertDatabaseCount('users', 1);
    $this->assertDatabaseCount('simulation_sessions', 1);
    $this->assertDatabaseHas('simulation_sessions', [
        'user_id' => $user->getKey(),
        'starting_balance_eur' => '10000.00',
        'cash_balance_eur' => '10000.00',
        'market_start_at' => '2024-08-04 22:00:00',
        'market_end_at' => '2024-08-05 22:00:00',
        'closed_at' => null,
    ]);
    $this->assertDatabaseEmpty('holdings');
    $this->assertDatabaseEmpty('orders');
});

it('preserves the demo user and existing rounds when seeded again', function (?string $closedAt) {
    $this->seed(TradingDemoSeeder::class);

    $user = User::query()->where('email', 'demo@tradingtrainer.test')->firstOrFail();
    $sessionId = DB::table('simulation_sessions')->where('user_id', $user->getKey())->value('id');

    DB::table('simulation_sessions')->where('id', $sessionId)->update([
        'cash_balance_eur' => '9880.00',
        'closed_at' => $closedAt,
    ]);

    $this->seed(TradingDemoSeeder::class);

    $this->assertDatabaseCount('users', 1);
    $this->assertDatabaseHas('users', ['id' => $user->getKey(), 'password' => $user->password]);
    $this->assertDatabaseCount('simulation_sessions', 1);
    $this->assertDatabaseHas('simulation_sessions', [
        'id' => $sessionId,
        'starting_balance_eur' => '10000.00',
        'cash_balance_eur' => '9880.00',
        'closed_at' => $closedAt,
    ]);
})->with([
    'open round' => [null],
    'closed round' => ['2026-12-07 12:00:00'],
]);
