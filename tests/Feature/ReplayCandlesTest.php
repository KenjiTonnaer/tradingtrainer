<?php

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Http;
use Inertia\Inertia;
use Inertia\Testing\AssertableInertia;

function replayTestCandles(int $count, int $interval, int $startTime = 1_722_808_800_000): array
{
    $candles = [];

    for ($index = 0; $index < $count; $index++) {
        $openTime = $startTime + $index * $interval;
        $candles[] = [$openTime, '50000.25', '50500.50', '49800.10', '50100.75', '1.25', $openTime + $interval - 1, '100000.00', 34, '0.75', '60000.00', '0'];
    }

    return $candles;
}

test('loads the same historical day for each replay timeframe', function (string $pair, string $timeframe, int $count, int $interval) {
    Http::preventStrayRequests();
    Http::fake([
        "https://data-api.binance.vision/api/v3/klines?symbol={$pair}&interval={$timeframe}&limit={$count}&startTime=1722808800000&endTime=1722895199999" => Http::response(replayTestCandles($count, $interval * 1000)),
    ]);

    $response = $this->getJson(route('market.replay-candles', ['pair' => $pair, 'timeframe' => $timeframe]));

    $response->assertOk()
        ->assertJsonPath('pair', $pair)
        ->assertJsonPath('timeframe', $timeframe)
        ->assertJsonPath('startTime', 1_722_808_800)
        ->assertJsonPath('endTime', 1_722_895_200)
        ->assertJsonPath('intervalSeconds', $interval)
        ->assertJsonCount($count, 'candles')
        ->assertJsonCount($count, 'closingPrices')
        ->assertJsonPath('closingPrices.0', '50100.75')
        ->assertJsonPath('candles.0', [
            'time' => 1_722_808_800,
            'open' => 50000.25,
            'high' => 50500.50,
            'low' => 49800.10,
            'close' => 50100.75,
        ])
        ->assertJsonPath('candles.'.($count - 1).'.time', 1_722_895_200 - $interval);
    Http::assertSentCount(1);
})->with([
    'five minutes' => ['BTCEUR', '5m', 288, 300],
    'thirty minutes' => ['ETHEUR', '30m', 48, 1800],
    'one hour' => ['BTCEUR', '1h', 24, 3600],
]);

test('rejects historical candles that do not cover the fixed day in order', function (array $candles) {
    Exceptions::fake();
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?*' => Http::response($candles),
    ]);

    $this->getJson(route('market.replay-candles'))
        ->assertServiceUnavailable()
        ->assertExactJson(['candles' => []]);

    Exceptions::assertReported(UnexpectedValueException::class);
})->with([
    'missing candle' => [replayTestCandles(23, 3_600_000)],
    'wrong day' => [replayTestCandles(24, 3_600_000, 1_722_812_400_000)],
    'wrong order' => [array_reverse(replayTestCandles(24, 3_600_000))],
]);

test('rejects an unsupported pair or timeframe before requesting the historical data', function (array $query) {
    Http::preventStrayRequests();
    Http::fake([]);

    $this->getJson(route('market.replay-candles', $query))->assertNotFound();

    Http::assertNothingSent();
})->with([
    'unknown pair' => [['pair' => 'BTCUSDT']],
    'unknown timeframe' => [['timeframe' => '1m']],
]);

test('returns a service unavailable response if Binance cannot be reached', function () {
    Exceptions::fake();
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?*' => Http::failedConnection(),
    ]);

    $this->getJson(route('market.replay-candles'))
        ->assertServiceUnavailable()
        ->assertExactJson(['candles' => []]);

    Exceptions::assertReported(ConnectionException::class);
});

test('opens the historical chart without requesting live prices', function (string $routeName, array $query) {
    $this->withoutVite();
    Inertia::disableSsr();

    Http::preventStrayRequests();
    Http::fake([]);

    $this->get(route($routeName, [
        'pair' => 'ETHEUR',
        'timeframe' => '30m',
        ...$query,
    ]))->assertInertia(fn (AssertableInertia $page) => $page
        ->component('market/chart')
        ->where('isReplay', true)
        ->where('selectedPair', 'ETHEUR')
        ->where('selectedTimeframe', '30m')
        ->where('candles', [])
        ->where('latestTrade', null));

    Http::assertNothingSent();
})->with([
    'historical data page' => ['market.history', []],
    'existing replay link' => ['market.chart', ['mode' => 'replay']],
]);
