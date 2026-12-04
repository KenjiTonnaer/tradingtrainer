<?php

use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Http;
use Inertia\Inertia;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->withoutVite();
    Inertia::disableSsr();
});

test('refreshes only the last trade for the requested trading pair', function () {
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/trades?symbol=ETHEUR&limit=1' => Http::response([
            ['price' => '2106.12', 'time' => 1764547247654],
        ]),
    ]);

    $response = $this->getJson(route('market.latest-trade', ['pair' => 'ETHEUR']));

    $response->assertOk()->assertExactJson([
        'trade' => ['price' => 2106.12, 'time' => 1764547247654],
    ]);
    Http::assertSentCount(1);
});

test('returns 503 when the last trade cannot be refreshed', function () {
    Exceptions::fake();
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/trades?symbol=BTCEUR&limit=1' => Http::response([], 503),
    ]);

    $response = $this->getJson(route('market.latest-trade', ['pair' => 'BTCEUR']));

    $response->assertServiceUnavailable()->assertExactJson(['trade' => null]);
    Exceptions::assertReported(UnexpectedValueException::class);
});

test('returns 404 before fetching the last trade for an unsupported pair', function () {
    Http::preventStrayRequests();
    Http::fake([]);

    $response = $this->getJson(route('market.latest-trade', ['pair' => 'BTCUSDT']));

    $response->assertNotFound();
    Http::assertNothingSent();
});

test('refreshes only candles for the selected pair and timeframe', function () {
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?symbol=ETHEUR&interval=5m&limit=288' => Http::response([
            [1764547200000, '2100.25', '2125.50', '2070.10', '2105.75', '1.25', 1764547499999, '2600.00', 34, '0.75', '1550.00', '0'],
            [1764547500000, '2105.75', '2120.50', '2090.10', '2106.12', '1.25', 1764547799999, '2600.00', 34, '0.75', '1550.00', '0'],
        ]),
    ]);

    $response = $this->getJson(route('market.candles', ['pair' => 'ETHEUR', 'timeframe' => '5m']));

    $response->assertOk()->assertExactJson(['candles' => [
        ['time' => 1764547200, 'open' => 2100.25, 'high' => 2125.50, 'low' => 2070.10, 'close' => 2105.75],
        ['time' => 1764547500, 'open' => 2105.75, 'high' => 2120.50, 'low' => 2090.10, 'close' => 2106.12],
    ]]);
    Http::assertSentCount(1);
});

test('returns 503 when candles cannot be refreshed', function () {
    Exceptions::fake();
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?symbol=BTCEUR&interval=1h&limit=24' => Http::response([], 503),
    ]);

    $response = $this->getJson(route('market.candles', ['pair' => 'BTCEUR', 'timeframe' => '1h']));

    $response->assertServiceUnavailable()->assertExactJson(['candles' => []]);
    Exceptions::assertReported(UnexpectedValueException::class);
});

test('returns 404 before refreshing candles for an unsupported timeframe', function () {
    Http::preventStrayRequests();
    Http::fake([]);

    $response = $this->getJson(route('market.candles', ['timeframe' => '1m']));

    $response->assertNotFound();
    Http::assertNothingSent();
});

test('passes verified EUR prices and opening times in UTC seconds to the chart', function (string $routeName) {
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?symbol=BTCEUR&interval=1h&limit=24' => Http::response([
            [1764547200000, '80000.25', '80500.50', '79900.10', '80300.75', '1.25', 1764550799999, '100000.00', 34, '0.75', '60000.00', '0'],
        ]),
        'https://data-api.binance.vision/api/v3/trades?symbol=BTCEUR&limit=1' => Http::response([
            ['price' => '80303.45', 'time' => 1764547245123],
        ]),
    ]);

    $response = $this->get(route($routeName));

    $response->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('market/chart')
        ->where('isReplay', false)
        ->where('selectedPair', 'BTCEUR')
        ->where('pairs', ['BTCEUR' => 'BTC/EUR', 'ETHEUR' => 'ETH/EUR'])
        ->where('selectedTimeframe', '1h')
        ->where('candleIntervalMilliseconds', 3600000)
        ->where('timeframes', [
            ['value' => '5m', 'label' => '5 min'],
            ['value' => '30m', 'label' => '30 min'],
            ['value' => '1h', 'label' => '1 uur'],
        ])
        ->where('latestTrade', ['price' => 80303.45, 'time' => 1764547245123])
        ->where('candles', [
            ['time' => 1764547200, 'open' => 80000.25, 'high' => 80500.50, 'low' => 79900.10, 'close' => 80300.75],
        ]));
    Http::assertSentCount(2);
})->with(['market.chart', 'market.trading']);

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

test('loads the selected candle interval for the same Ethereum pair', function (string $timeframe, int $limit, int $openTime, int $closeTime, int $expectedOpenTime) {
    Http::preventStrayRequests();
    Http::fake([
        "https://data-api.binance.vision/api/v3/klines?symbol=ETHEUR&interval={$timeframe}&limit={$limit}" => Http::response([
            [$openTime, '2100.25', '2125.50', '2070.10', '2105.75', '1.25', $closeTime, '2600.00', 34, '0.75', '1550.00', '0'],
        ]),
        'https://data-api.binance.vision/api/v3/trades?symbol=ETHEUR&limit=1' => Http::response([
            ['price' => '2106.12', 'time' => 1764550805123],
        ]),
    ]);

    $response = $this->get(route('market.chart', ['pair' => 'ETHEUR', 'timeframe' => $timeframe]));

    $response->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('market/chart')
        ->where('selectedPair', 'ETHEUR')
        ->where('selectedTimeframe', $timeframe)
        ->where('latestTrade', ['price' => 2106.12, 'time' => 1764550805123])
        ->where('candles', [
            ['time' => $expectedOpenTime, 'open' => 2100.25, 'high' => 2125.50, 'low' => 2070.10, 'close' => 2105.75],
        ]));
    Http::assertSentCount(2);
})->with([
    'five minutes' => ['5m', 288, 1764547500000, 1764547799999, 1764547500],
    'thirty minutes' => ['30m', 48, 1764549000000, 1764550799999, 1764549000],
    'one hour' => ['1h', 24, 1764547200000, 1764550799999, 1764547200],
]);

test('rejects candles opened outside the selected timeframe boundary', function () {
    Exceptions::fake();
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?symbol=ETHEUR&interval=30m&limit=48' => Http::response([
            [1764547500000, '2100.25', '2125.50', '2070.10', '2105.75', '1.25', 1764549299999, '2600.00', 34, '0.75', '1550.00', '0'],
        ]),
        'https://data-api.binance.vision/api/v3/trades?symbol=ETHEUR&limit=1' => Http::response([
            ['price' => '2106.12', 'time' => 1764550805123],
        ]),
    ]);

    $response = $this->get(route('market.chart', ['pair' => 'ETHEUR', 'timeframe' => '30m']));

    $response->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('market/chart')
        ->where('selectedPair', 'ETHEUR')
        ->where('selectedTimeframe', '30m')
        ->where('candles', [])
        ->where('latestTrade', ['price' => 2106.12, 'time' => 1764550805123]));
    Exceptions::assertReported(UnexpectedValueException::class);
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

test('rejects unsupported and malformed timeframes before requesting data', function (array|string $timeframe) {
    Http::preventStrayRequests();
    Http::fake([]);

    $this->get(route('market.chart', ['timeframe' => $timeframe]))->assertNotFound();

    Http::assertNothingSent();
})->with([
    'unsupported timeframe' => ['1m'],
    'array instead of timeframe' => [['5m']],
]);
