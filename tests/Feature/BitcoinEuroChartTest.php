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
    ]);

    $response = $this->get(route('market.chart'));

    $response->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('market/chart')
        ->where('candles', [
            ['time' => 1764547200, 'open' => 80000.25, 'high' => 80500.50, 'low' => 79900.10, 'close' => 80300.75],
        ]));
    Http::assertSentCount(1);
});

test('opens the chart without prices when Binance returns invalid data', function () {
    Exceptions::fake();
    Http::preventStrayRequests();
    Http::fake([
        'https://data-api.binance.vision/api/v3/klines?symbol=BTCEUR&interval=1h&limit=24' => Http::response([
            [1764547200000, '80000.25', '80500.50', '79900.10', '80300.75', '1.25', 1764550799999, '100000.00', 34, '0.75', '60000.00', '0'],
            [1764550800000, '80300.75', '80501.50', '79900.10', '80600.75', '1.25', 1764554399999, '100000.00', 34, '0.75', '60000.00', '0'],
        ]),
    ]);

    $response = $this->get(route('market.chart'));

    $response->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('market/chart')
        ->where('candles', []));
    Http::assertSentCount(1);
    Exceptions::assertReported(UnexpectedValueException::class);
});
