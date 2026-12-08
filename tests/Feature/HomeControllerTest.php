<?php

use App\Models\User;
use Database\Seeders\TradingDemoSeeder;
use Illuminate\Support\Facades\Http;
use Inertia\Inertia;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->withoutVite();
    Inertia::disableSsr();
    $this->withSession(['_token' => 'demo-test-token'])->withHeader('X-CSRF-TOKEN', 'demo-test-token');
});

test('starts the local trading demo with the seeded user and retains it across chart pages', function () {
    $this->app->instance('env', 'local');
    $this->seed(TradingDemoSeeder::class);
    $demo = User::query()->where('email', 'demo@tradingtrainer.test')->sole();

    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?*' => Http::response([
            [1764547200000, '2100.25', '2125.50', '2070.10', '2105.75', '1.25', 1764550799999, '2600.00', 34, '0.75', '1550.00', '0'],
        ]),
        'https://data-api.binance.vision/api/v3/trades?*' => Http::response([
            ['price' => '2106.12', 'time' => 1764547247654],
        ]),
    ]);

    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('welcome')->where('demoStartUrl', '/demo/start'));

    $this->get(route('market.history'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('localDemoActive', false)
            ->where('replayAccount', null));

    $this->post(route('demo.start'), ['user_id' => 999])
        ->assertRedirect(route('market.trading'))
        ->assertSessionHas('trading_demo_user_id', $demo->id);

    $this->get(route('market.trading'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('market/chart')
            ->where('localDemoActive', true)
            ->where('isReplay', false)
            ->where('replayAccount', null));

    $this->get(route('market.history'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('localDemoActive', true)
            ->where('isReplay', true)
            ->where('replayAccount', [
                'cashBalanceEur' => '10000.00',
                'heldQuantity' => '0.000000000000',
                'orders' => [],
            ]));

    $this->post(route('demo.start'))
        ->assertRedirect(route('market.trading'))
        ->assertSessionHas('trading_demo_user_id', $demo->id);

    $this->assertGuest();
    $this->assertDatabaseCount('users', 1);
    $this->assertDatabaseCount('simulation_sessions', 1);
});

test('preserves the signed-in user when they start a separate local demo', function () {
    $this->app->instance('env', 'local');
    $this->seed(TradingDemoSeeder::class);
    $demo = User::query()->where('email', 'demo@tradingtrainer.test')->sole();
    $account = User::factory()->create();

    $this->actingAs($account)->post(route('demo.start'))
        ->assertRedirect(route('market.trading'))
        ->assertSessionHas('trading_demo_user_id', $demo->id);

    $this->assertAuthenticatedAs($account);
});

test('rejects starting the local demo without a valid form token', function () {
    $this->app->instance('env', 'local');

    $this->withHeader('X-CSRF-TOKEN', 'invalid-token')
        ->post(route('demo.start'))
        ->assertStatus(419)
        ->assertSessionMissing('trading_demo_user_id');
});

test('asks for the demo seeder when no demo round exists', function () {
    $this->app->instance('env', 'local');
    $demo = User::factory()->create(['email' => 'demo@tradingtrainer.test']);

    $this->withSession(['trading_demo_user_id' => $demo->id])
        ->get(route('market.history'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('localDemoActive', false)
            ->where('replayAccount', null));

    $this->post(route('demo.start'))
        ->assertRedirect(route('home'))
        ->assertSessionHasErrors([
            'demo' => 'De lokale demo is nog niet klaargezet. Voer de demoseeder uit en probeer het opnieuw.',
        ])
        ->assertSessionMissing('trading_demo_user_id');

    $this->assertDatabaseEmpty('simulation_sessions');
});

test('keeps starting the demo restricted to local loopback requests', function (string $environment, string $address) {
    $this->app->instance('env', $environment);
    $this->withServerVariables(['REMOTE_ADDR' => $address]);

    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('demoStartUrl', null));

    $this->post(route('demo.start'))->assertNotFound()->assertSessionMissing('trading_demo_user_id');

    $this->withSession(['trading_demo_user_id' => 999])
        ->get(route('market.history'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('localDemoActive', false)
            ->where('replayAccount', null));
})->with([
    'production on loopback' => ['production', '127.0.0.1'],
    'local from the network' => ['local', '192.0.2.10'],
]);
