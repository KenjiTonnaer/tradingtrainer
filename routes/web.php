<?php

use App\Http\Controllers\MarketChartController;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'welcome')->name('home');
Route::get('/handelen', [MarketChartController::class, 'trading'])->name('market.trading');
Route::get('/historische-data', [MarketChartController::class, 'history'])->name('market.history');
Route::get('/grafiek', MarketChartController::class)->name('market.chart');
Route::get('/grafiek/koers', [MarketChartController::class, 'latestTrade'])->name('market.latest-trade');
Route::get('/grafiek/candles', [MarketChartController::class, 'candles'])->name('market.candles');
Route::get('/grafiek/historisch', [MarketChartController::class, 'replayCandles'])->name('market.replay-candles');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'dashboard')->name('dashboard');
});

require __DIR__.'/settings.php';
