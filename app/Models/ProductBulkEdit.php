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
        'status',
        'starts_at',
        'ends_at',
        'product_ids',
        'reverted_at',
    ];

    protected $hidden = ['product_ids'];

    public const STATUS_SCHEDULED = 'scheduled';
    public const STATUS_APPLIED = 'applied';
    public const STATUS_REVERTED = 'reverted';
    public const STATUS_CANCELLED = 'cancelled';

    protected $casts = [
        'changes' => 'array',
        'product_count' => 'integer',
        'reverted_at' => 'datetime',
        'starts_at' => 'datetime',
        'ends_at' => 'datetime',
        'product_ids' => 'array',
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
