<?php

use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Http;
use Inertia\Inertia;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->withoutVite();
    Inertia::disableSsr();
});

test('passes verified EUR prices and opening times in UTC seconds to the chart', function () {
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?symbol=BTCEUR&interval=1h&limit=24' => Http::response([
            [1764547200000, '80000.25', '80500.50', '79900.10', '80300.75', '1.25', 1764550799999, '100000.00', 34, '0.75', '60000.00', '0'],
        ]),
        'https://data-api.binance.vision/api/v3/trades?symbol=BTCEUR&limit=1' => Http::response([
            ['price' => '80303.45', 'time' => 1764547245123],
        ]),
    ]);

    $response = $this->get(route('market.chart'));

    $response->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('market/chart')
        ->where('selectedPair', 'BTCEUR')
        ->where('pairs', ['BTCEUR' => 'BTC/EUR', 'ETHEUR' => 'ETH/EUR'])
        ->where('latestTrade', ['price' => 80303.45, 'time' => 1764547245123])
        ->where('candles', [
            ['time' => 1764547200, 'open' => 80000.25, 'high' => 80500.50, 'low' => 79900.10, 'close' => 80300.75],
        ]));
    Http::assertSentCount(2);
});

test('uses the Ethereum pair for both requests on the same chart page', function () {
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?symbol=ETHEUR&interval=1h&limit=24' => Http::response([
            [1764547200000, '2100.25', '2125.50', '2070.10', '2105.75', '1.25', 1764550799999, '2600.00', 34, '0.75', '1550.00', '0'],
        ]),
        'https://data-api.binance.vision/api/v3/trades?symbol=ETHEUR&limit=1' => Http::response([
            ['price' => '2106.12', 'time' => 1764547247654],
        ]),
    ]);

    $response = $this->get(route('market.chart', ['pair' => 'ETHEUR']));

    $response->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('market/chart')
        ->where('selectedPair', 'ETHEUR')
        ->where('latestTrade', ['price' => 2106.12, 'time' => 1764547247654])
        ->where('candles', [
            ['time' => 1764547200, 'open' => 2100.25, 'high' => 2125.50, 'low' => 2070.10, 'close' => 2105.75],
        ]));
    Http::assertSentCount(2);
});

test('retains the last trade when Binance returns invalid candles', function () {
    Exceptions::fake();
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?symbol=BTCEUR&interval=1h&limit=24' => Http::response([
            [1764547200000, '80000.25', '80500.50', '79900.10', '80300.75', '1.25', 1764550799999, '100000.00', 34, '0.75', '60000.00', '0'],
            [1764550800000, '80300.75', '80501.50', '79900.10', '80600.75', '1.25', 1764554399999, '100000.00', 34, '0.75', '60000.00', '0'],
        ]),
        'https://data-api.binance.vision/api/v3/trades?symbol=BTCEUR&limit=1' => Http::response([
            ['price' => '80303.45', 'time' => 1764547245123],
        ]),
    ]);

    $response = $this->get(route('market.chart'));

    $response->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('market/chart')
        ->where('candles', [])
        ->where('latestTrade', ['price' => 80303.45, 'time' => 1764547245123]));
    Http::assertSentCount(2);
    Exceptions::assertReported(UnexpectedValueException::class);
});

test('still opens the candles when the last trade is unavailable or invalid', function (array $trades) {
    Exceptions::fake();
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?symbol=ETHEUR&interval=1h&limit=24' => Http::response([
            [1764547200000, '2100.25', '2125.50', '2070.10', '2105.75', '1.25', 1764550799999, '2600.00', 34, '0.75', '1550.00', '0'],
        ]),
        'https://data-api.binance.vision/api/v3/trades?symbol=ETHEUR&limit=1' => Http::response($trades),
    ]);

    $response = $this->get(route('market.chart', ['pair' => 'ETHEUR']));

    $response->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('market/chart')
        ->where('selectedPair', 'ETHEUR')
        ->where('latestTrade', null)
        ->has('candles', 1));
    Http::assertSentCount(2);
    Exceptions::assertReported(UnexpectedValueException::class);
})->with([
    'empty list' => [[]],
    'invalid price' => [[['price' => '0', 'time' => 1764547247654]]],
    'missing time' => [[['price' => '2106.12']]],
]);

test('rejects unsupported and malformed trading pairs before requesting data', function (array|string $pair) {
    Http::preventStrayRequests();
    Http::fake([]);

    $this->get(route('market.chart', ['pair' => $pair]))->assertNotFound();

    Http::assertNothingSent();
})->with([
    'unsupported symbol' => ['BTCUSDT'],
    'array instead of symbol' => [['ETHEUR']],
]);
