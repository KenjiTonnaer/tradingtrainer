<?php

namespace App\Http\Controllers;

use App\Actions\PlaceReplayOrder;
use App\MarketPair;
use App\MarketTimeframe;
use App\TradingDemo;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ReplayOrderController extends Controller
{
    public function store(Request $request, PlaceReplayOrder $placeOrder): JsonResponse
    {
        abort_unless(TradingDemo::isActive($request), 404);

        $data = $request->validate([
            'session_id' => ['required', 'integer', 'min:1'],
            'client_order_id' => ['required', 'uuid:4'],
            'pair' => ['required', Rule::in(array_keys(MarketPair::LABELS))],
            'timeframe' => ['required', Rule::enum(MarketTimeframe::class)],
            'side' => ['required', Rule::in(['buy', 'sell'])],
            'amount' => ['bail', 'required', 'string', 'regex:/\A[0-9]{1,22}(?:\.[0-9]{1,2})?\z/', 'numeric', 'gt:0'],
            'replay_time' => ['required', 'integer'],
        ], [
            'amount.*' => 'Vul een positief bedrag in euro’s in met maximaal twee decimalen.',
            'replay_time.*' => 'Start de simulatie en wacht op een afgeronde candle.',
        ]);

        return response()->json(['order' => $placeOrder->handle(
            (int) $request->session()->get(TradingDemo::SESSION_KEY),
            (int) $data['session_id'],
            strtolower($data['client_order_id']),
            $data['pair'],
            MarketTimeframe::from($data['timeframe']),
            $data['side'],
            $data['amount'],
            (int) $data['replay_time'],
        )]);
    }
}
