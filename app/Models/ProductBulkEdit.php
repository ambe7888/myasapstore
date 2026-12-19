<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProductBulkEdit extends Model
{
    protected $fillable = [
        'store_id',
        'user_id',
        'label',
        'changes',
        'product_count',
        'reverted_at',
    ];

    protected $casts = [
        'changes' => 'array',
        'product_count' => 'integer',
        'reverted_at' => 'datetime',
    ];

    public function items(): HasMany
    {
        return $this->hasMany(ProductBulkEditItem::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }
}
