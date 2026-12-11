<?php

use App\Http\Controllers\HomeController;
use App\Http\Controllers\MarketChartController;
use App\Http\Controllers\ReplayOrderController;
use App\Http\Controllers\ReplaySessionController;
use Illuminate\Support\Facades\Route;

Route::get('/', HomeController::class)->name('home');
Route::post('/demo/start', [HomeController::class, 'startDemo'])->name('demo.start');
Route::get('/handelen', [MarketChartController::class, 'trading'])->name('market.trading');
Route::get('/historische-data', [MarketChartController::class, 'history'])->name('market.history');
Route::get('/grafiek', MarketChartController::class)->name('market.chart');
Route::get('/grafiek/koers', [MarketChartController::class, 'latestTrade'])->name('market.latest-trade');
Route::get('/grafiek/candles', [MarketChartController::class, 'candles'])->name('market.candles');
Route::get('/grafiek/historisch', [MarketChartController::class, 'replayCandles'])->name('market.replay-candles');

Route::post('/historische-data/orders', [ReplayOrderController::class, 'store'])->name('market.replay-orders.store');
Route::post('/historische-data/nieuwe-test', ReplaySessionController::class)->name('market.replay-sessions.store');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'dashboard')->name('dashboard');
});

require __DIR__.'/settings.php';
