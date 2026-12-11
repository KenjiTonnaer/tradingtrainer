<?php

namespace Database\Seeders;

use App\Models\User;
use App\TradingDemo;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TradingDemoSeeder extends Seeder
{
    public const string DEMO_EMAIL = TradingDemo::EMAIL;

    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            return;
        }

        DB::transaction(function (): void {
            $user = User::query()->createOrFirst(
                ['email' => self::DEMO_EMAIL],
                ['name' => 'TradingTrainer Demo', 'password' => Str::random(64)],
            );

            User::query()->lockForUpdate()->findOrFail($user->getKey());

            $hasSession = DB::table('simulation_sessions')
                ->where('user_id', $user->getKey())
                ->lockForUpdate()
                ->first(['id']);

            if ($hasSession !== null) {
                return;
            }

            TradingDemo::createSession($user->getKey());
        }, attempts: 3);
    }
}
