<?php

namespace App\Http\Controllers;

use App\MarketPair;
use App\MarketTimeframe;
use App\TradingDemo;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ReplaySessionController extends Controller
{
    public function __invoke(Request $request): RedirectResponse
    {
        abort_unless(TradingDemo::isActive($request), 404);

        $data = $request->validate([
            'session_id' => ['required', 'integer', 'min:1'],
            'pair' => ['required', Rule::in(array_keys(MarketPair::LABELS))],
            'timeframe' => ['required', Rule::enum(MarketTimeframe::class)],
        ]);

        $userId = (int) $request->session()->get(TradingDemo::SESSION_KEY);
        TradingDemo::restartSession($userId, (int) $data['session_id']);

        return to_route('market.history', [
            'pair' => $data['pair'],
            'timeframe' => $data['timeframe'],
        ], 303);
    }
}
