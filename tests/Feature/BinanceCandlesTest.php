<?php

use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

test('shows the verified BTC/EUR candle after one Binance request', function () {
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?*' => Http::response([
            [1764547200000, '80000.00', '80500.00', '79900.00', '80300.00', '1.25', 1764550799999, '100000.00', 34, '0.75', '60000.00', '0'],
        ]),
    ]);

    $this->artisan('market:binance-candles')
        ->expectsTable(['Open time (ms, UTC)', 'Open (EUR)', 'High (EUR)', 'Low (EUR)', 'Close (EUR)'], [
            ['1764547200000', '80000.00', '80500.00', '79900.00', '80300.00'],
        ])
        ->assertSuccessful();

    Http::assertSentCount(1);
    Http::assertSent(fn (Request $request): bool => $request->method() === 'GET'
        && $request->url() === 'https://data-api.binance.vision/api/v3/klines?symbol=BTCEUR&interval=1h&limit=3');
});

test('rejects an HTTP 429 error from Binance before reading prices', function () {
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?*' => Http::response(['code' => -1003], 429),
    ]);

    $this->artisan('market:binance-candles')
        ->expectsOutput('Binance returned HTTP 429.')
        ->assertFailed();

    Http::assertSentCount(1);
});

test('reports when the connection to Binance fails', function () {
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?*' => Http::failedConnection(),
    ]);

    $this->artisan('market:binance-candles')
        ->expectsOutput('Could not connect to Binance.')
        ->assertFailed();
});

test('rejects unusable Binance data even when the HTTP status is 200', function (array|string $body, string $error) {
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?*' => Http::response($body),
    ]);

    $this->artisan('market:binance-candles')
        ->expectsOutput($error)
        ->doesntExpectOutputToContain('Open time (ms, UTC)')
        ->assertFailed();

    Http::assertSentCount(1);
})->with([
    'empty list' => [[], 'Binance did not return a non-empty candle list.'],
    'JSON object' => ['{"0":[]}', 'Binance did not return a non-empty candle list.'],
    'invalid JSON' => ['<html>Unavailable</html>', 'Binance did not return a non-empty candle list.'],
    'incomplete row' => [[[1764547200000, '80000.00']], 'Candle 1 does not have the expected 12 fields.'],
]);

test('rejects the whole list when the second candle contains invalid timing or prices', function (array $overrides, string $error) {
    $firstCandle = [1764547200000, '80000.00', '80500.00', '79900.00', '80300.00', '1.25', 1764550799999, '100000.00', 34, '0.75', '60000.00', '0'];
    $secondCandle = array_replace($firstCandle, [0 => 1764550800000, 6 => 1764554399999], $overrides);

    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?*' => Http::response([$firstCandle, $secondCandle]),
    ]);

    $this->artisan('market:binance-candles')
        ->expectsOutput($error)
        ->doesntExpectOutputToContain('Open time (ms, UTC)')
        ->assertFailed();

    Http::assertSentCount(1);
})->with([
    'duplicate opening time' => [[0 => 1764547200000], 'Candle 2 has an invalid opening time.'],
    'opening time outside an hour boundary' => [[0 => 1764550800001], 'Candle 2 has an invalid opening time.'],
    'non-numeric opening price' => [[1 => 'missing'], 'Candle 2 contains an invalid price.'],
    'zero opening price' => [[1 => '0'], 'Candle 2 contains an invalid price.'],
    'closing price above the high' => [[4 => '80600.00'], 'Candle 2 has inconsistent prices.'],
]);
