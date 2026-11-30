<?php

use App\Actions\FetchBinanceMarketData;
use Illuminate\Foundation\Inspiring;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('market:binance-candles', function (FetchBinanceMarketData $marketData): int {
    try {
        $rows = $marketData->candles('BTCEUR');
    } catch (ConnectionException) {
        $this->error('Could not connect to Binance.');

        return 1;
    } catch (UnexpectedValueException $exception) {
        $this->error($exception->getMessage());

        return 1;
    }

    $this->table(['Open time (ms, UTC)', 'Open (EUR)', 'High (EUR)', 'Low (EUR)', 'Close (EUR)'], $rows);

    return 0;
})->purpose('Fetch and verify a sample of BTC/EUR hourly candles from Binance');
