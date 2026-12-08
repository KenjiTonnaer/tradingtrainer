<?php

namespace App\Http\Controllers;

use App\TradingDemo;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class HomeController extends Controller
{
    public function __invoke(Request $request): Response
    {
        return Inertia::render('welcome', [
            'demoStartUrl' => TradingDemo::isAvailable($request)
                ? route('demo.start', absolute: false)
                : null,
        ]);
    }

    public function startDemo(Request $request): RedirectResponse
    {
        abort_unless(TradingDemo::isAvailable($request), 404);

        $demoUserId = TradingDemo::userId();

        if ($demoUserId === null) {
            $request->session()->forget(TradingDemo::SESSION_KEY);

            return to_route('home')->withErrors([
                'demo' => 'De lokale demo is nog niet klaargezet. Voer de demoseeder uit en probeer het opnieuw.',
            ]);
        }

        $request->session()->put(TradingDemo::SESSION_KEY, $demoUserId);

        return to_route('market.trading');
    }
}
