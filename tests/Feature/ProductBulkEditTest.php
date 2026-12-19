<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\ProductBulkEdit;
use App\Models\Store;
use App\Models\User;
use App\Services\ProductBulkEditService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProductBulkEditTest extends TestCase
{
    use RefreshDatabase;

    private User $user;
    private Store $store;
    private Category $shoes;
    private Category $bags;

    protected function setUp(): void
    {
        parent::setUp();

        // superadmin: no plan limits involved
        $this->user = User::factory()->create(['type' => 'superadmin']);
        $this->store = Store::create(['name' => 'Shop', 'slug' => 'shop', 'user_id' => $this->user->id]);
        $this->shoes = Category::create(['name' => 'Shoes', 'slug' => 'shoes', 'store_id' => $this->store->id]);
        $this->bags = Category::create(['name' => 'Bags', 'slug' => 'bags', 'store_id' => $this->store->id]);
    }

    private function product(array $attributes = []): Product
    {
        return Product::create(array_merge([
            'name' => 'P',
            'price' => 10000,
            'stock' => 5,
            'store_id' => $this->store->id,
            'category_id' => $this->shoes->id,
        ], $attributes));
    }

    private function service(): ProductBulkEditService
    {
        return app(ProductBulkEditService::class);
    }

    public function test_same_promo_price_on_a_category_then_restore(): void
    {
        $a = $this->product(['price' => 10000]);
        $b = $this->product(['price' => 12000, 'sale_price' => 11000]);
        $cheap = $this->product(['price' => 4000]);
        $other = $this->product(['price' => 9000, 'category_id' => $this->bags->id]);

        $query = Product::whereHas('categories', fn ($q) => $q->where('categories.id', $this->shoes->id));
        $result = $this->service()->apply($query, ['sale_price' => ['mode' => 'set', 'value' => 5000]], $this->store->id, $this->user, 'Promo Noël');

        $this->assertSame(2, $result['updated']);
        $this->assertSame(1, $result['skipped_sale']);
        $this->assertEquals(5000, $a->fresh()->sale_price);
        $this->assertEquals(5000, $b->fresh()->sale_price);
        $this->assertEquals(10000, $a->fresh()->price);
        $this->assertNull($cheap->fresh()->sale_price);
        $this->assertNull($other->fresh()->sale_price);

        $revert = $this->service()->revert($result['bulk_edit']);

        $this->assertSame(2, $revert['restored']);
        $this->assertNull($a->fresh()->sale_price);
        $this->assertEquals(11000, $b->fresh()->sale_price);
        $this->assertNotNull($result['bulk_edit']->fresh()->reverted_at);
    }

    public function test_restore_does_not_overwrite_a_later_manual_change(): void
    {
        $a = $this->product(['price' => 10000]);
        $b = $this->product(['price' => 10000]);

        $result = $this->service()->apply(Product::query(), ['price' => ['mode' => 'decrease_percent', 'value' => 20]], $this->store->id, $this->user);
        $this->assertEquals(8000, $a->fresh()->price);

        $b->update(['price' => 7500]); // seller edits one product by hand

        $revert = $this->service()->revert($result['bulk_edit']);

        $this->assertSame(1, $revert['restored']);
        $this->assertSame(1, $revert['conflicts']);
        $this->assertEquals(10000, $a->fresh()->price);
        $this->assertEquals(7500, $b->fresh()->price);
    }

    public function test_categories_add_and_restore_keeps_secondary_categories(): void
    {
        $a = $this->product();
        $a->categories()->syncWithoutDetaching([$this->bags->id]);

        $result = $this->service()->apply(Product::query(), ['categories' => ['mode' => 'replace', 'ids' => [$this->bags->id]]], $this->store->id, $this->user);

        $a = $a->fresh();
        $this->assertSame($this->bags->id, $a->category_id);
        $this->assertEquals([$this->bags->id], $a->categories()->pluck('categories.id')->all());

        $this->service()->revert($result['bulk_edit']);

        $a = $a->fresh();
        $this->assertSame($this->shoes->id, $a->category_id);
        $this->assertEqualsCanonicalizing([$this->shoes->id, $this->bags->id], $a->categories()->pluck('categories.id')->all());
    }

    public function test_description_stock_and_status(): void
    {
        $a = $this->product(['description' => 'Hello', 'stock' => 3]);

        $result = $this->service()->apply(Product::query(), [
            'description' => ['mode' => 'append', 'value' => ' world'],
            'stock' => ['mode' => 'increase', 'value' => 2],
            'is_active' => ['mode' => 'set', 'value' => false],
        ], $this->store->id, $this->user);

        $a = $a->fresh();
        $this->assertSame('Hello world', $a->description);
        $this->assertSame(5, $a->stock);
        $this->assertFalse($a->is_active);

        $this->service()->revert($result['bulk_edit']);

        $a = $a->fresh();
        $this->assertSame('Hello', $a->description);
        $this->assertSame(3, $a->stock);
        $this->assertTrue($a->is_active);
    }

    public function test_no_history_when_nothing_changes(): void
    {
        $this->product(['stock' => 4]);

        $result = $this->service()->apply(Product::query(), ['stock' => ['mode' => 'set', 'value' => 4]], $this->store->id, $this->user);

        $this->assertSame(0, $result['updated']);
        $this->assertSame(0, ProductBulkEdit::count());
    }

    public function test_other_store_products_are_never_touched(): void
    {
        $otherUser = User::factory()->create(['type' => 'superadmin']);
        $otherStore = Store::create(['name' => 'Other', 'slug' => 'other', 'user_id' => $otherUser->id]);
        $foreign = Product::create(['name' => 'X', 'price' => 100, 'store_id' => $otherStore->id]);

        $this->service()->apply(Product::query(), ['price' => ['mode' => 'set', 'value' => 1]], $this->store->id, $this->user);

        $this->assertEquals(100, $foreign->fresh()->price);
    }

    public function test_select_all_in_category_promo_then_revert_via_http(): void
    {
        $this->withoutMiddleware();
        $user = $this->user;
        $store = $this->store;
        $user->update(['current_store' => $store->id]);
        $cat = $this->shoes;
        $other = $this->bags;
        $in = collect(range(1, 15))->map(fn ($i) => Product::create(['name' => "P$i", 'price' => 10000, 'store_id' => $store->id, 'category_id' => $cat->id]));
        $out = Product::create(['name' => 'Out', 'price' => 10000, 'store_id' => $store->id, 'category_id' => $other->id]);

        $this->actingAs($user)->from('/products')->post('/products/bulk', [
            'action' => 'edit',
            'select_all' => true,
            'filter_category_id' => $cat->id,
            'label' => 'Promo',
            'changes' => ['sale_price' => ['mode' => 'set', 'value' => 7000]],
        ])->assertRedirect('/products')->assertSessionHas('success');

        $this->assertSame(15, Product::where('store_id', $store->id)->where('sale_price', 7000)->count());
        $this->assertNull($out->fresh()->sale_price);

        $edit = ProductBulkEdit::where('store_id', $store->id)->firstOrFail();
        $this->assertSame(15, $edit->product_count);

        $this->actingAs($user)->get('/products/bulk-edits')->assertOk();

        $this->actingAs($user)->from('/products/bulk-edits')->post("/products/bulk-edits/{$edit->id}/revert")
            ->assertRedirect('/products/bulk-edits')->assertSessionHas('success');
        $this->assertSame(0, Product::where('store_id', $store->id)->whereNotNull('sale_price')->count());

        // move_category with explicit ids still works and is now undoable
        $this->actingAs($user)->post('/products/bulk', ['action' => 'move_category', 'ids' => [$in[0]->id], 'category_id' => $other->id])
            ->assertSessionHas('success');
        $this->assertSame($other->id, $in[0]->fresh()->category_id);
        $this->assertSame(2, ProductBulkEdit::where('store_id', $store->id)->count());

        // validation: percent off >= 100 rejected
        $this->actingAs($user)->post('/products/bulk', ['action' => 'edit', 'ids' => [$in[1]->id], 'changes' => ['sale_price' => ['mode' => 'percent_off', 'value' => 100]]])
            ->assertSessionHas('error');
    }
}
