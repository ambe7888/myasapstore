<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * History of bulk product edits: each batch keeps, per product, the values
     * before and after the edit so the seller can restore them in one click
     * (e.g. the end of a promotion).
     */
    public function up(): void
    {
        Schema::create('product_bulk_edits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained('stores')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('label')->nullable();
            $table->json('changes');
            $table->unsignedInteger('product_count')->default(0);
            $table->timestamp('reverted_at')->nullable();
            $table->timestamps();

            $table->index(['store_id', 'created_at']);
        });

        Schema::create('product_bulk_edit_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_bulk_edit_id')->constrained('product_bulk_edits')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->json('before');
            $table->json('after');
            $table->timestamps();

            $table->index('product_bulk_edit_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_bulk_edit_items');
        Schema::dropIfExists('product_bulk_edits');
    }
};
