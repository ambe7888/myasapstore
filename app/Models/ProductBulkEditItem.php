<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProductBulkEditItem extends Model
{
    protected $fillable = [
        'product_bulk_edit_id',
        'product_id',
        'before',
        'after',
    ];

    protected $casts = [
        'before' => 'array',
        'after' => 'array',
    ];

    public function bulkEdit(): BelongsTo
    {
        return $this->belongsTo(ProductBulkEdit::class, 'product_bulk_edit_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
