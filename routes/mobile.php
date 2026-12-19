<?php

use App\Http\Controllers\MobileApiController;
use App\Http\Middleware\MobileAuth;
use Illuminate\Support\Facades\Route;

// Loaded with prefix /api/mobile and no web middleware (stateless, no CSRF).
Route::post('login', [MobileApiController::class, 'login'])->middleware('throttle:10,1');

Route::get('app-version', [MobileApiController::class, 'appVersion']);

Route::middleware(MobileAuth::class)->group(function () {
    Route::post('logout', [MobileApiController::class, 'logout']);
    Route::get('me', [MobileApiController::class, 'me']);
    Route::get('dashboard', [MobileApiController::class, 'dashboard']);
    Route::get('orders-since', [MobileApiController::class, 'ordersSince']);
    Route::get('orders', [MobileApiController::class, 'orders']);
    Route::get('orders/{id}', [MobileApiController::class, 'order']);
    Route::post('orders/{id}/status', [MobileApiController::class, 'updateOrderStatus']);
    Route::post('orders/{id}/payment', [MobileApiController::class, 'updateOrderPayment']);
    Route::get('stores', [MobileApiController::class, 'stores']);

    Route::get('products', [MobileApiController::class, 'products']);
    // Declared before products/{id} so "bulk" / "bulk-edits" are not read as ids.
    Route::post('products/bulk', [MobileApiController::class, 'bulkProducts']);
    Route::get('products/bulk-edits', [MobileApiController::class, 'bulkEdits']);
    Route::post('products/bulk-edits/{id}/revert', [MobileApiController::class, 'revertBulkEdit']);
    Route::post('products/bulk-edits/{id}/end', [MobileApiController::class, 'bulkEditEnd']);
    Route::post('products', [MobileApiController::class, 'storeProduct']);
    Route::get('products/{id}', [MobileApiController::class, 'product']);
    Route::post('products/{id}', [MobileApiController::class, 'updateProduct']);
    Route::delete('products/{id}', [MobileApiController::class, 'deleteProduct']);

    Route::get('categories', [MobileApiController::class, 'categories']);
    Route::post('categories', [MobileApiController::class, 'storeCategory']);
    Route::post('categories/{id}', [MobileApiController::class, 'updateCategory']);
    Route::delete('categories/{id}', [MobileApiController::class, 'deleteCategory']);

    Route::get('funnels', [MobileApiController::class, 'funnels']);
    Route::post('funnels/{id}/status', [MobileApiController::class, 'updateFunnelStatus']);

    Route::get('settings', [MobileApiController::class, 'settings']);
    Route::post('settings', [MobileApiController::class, 'updateSettings']);
    Route::get('content', [MobileApiController::class, 'content']);
    Route::post('content', [MobileApiController::class, 'updateContent']);
    Route::post('content/image', [MobileApiController::class, 'uploadContentImage']);

    Route::get('shipping', [MobileApiController::class, 'shipping']);
    Route::post('shipping', [MobileApiController::class, 'storeShipping']);
    Route::post('shipping/{id}', [MobileApiController::class, 'updateShipping']);
    Route::delete('shipping/{id}', [MobileApiController::class, 'deleteShipping']);
});
