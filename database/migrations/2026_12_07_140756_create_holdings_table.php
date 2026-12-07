<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('holdings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('simulation_session_id')->constrained()->cascadeOnDelete();
            $table->string('symbol', 12);
            $table->decimal('quantity', 28, 12);
            $table->dateTime('created_at');
            $table->dateTime('updated_at');

            $table->unique(['simulation_session_id', 'symbol']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('holdings');
    }
};
