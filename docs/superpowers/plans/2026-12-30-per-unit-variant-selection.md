# Per-Unit Variant Selection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a customer selects quantity >= 2, allow choosing different variants per unit (e.g., shoe 1: red/42, shoe 2: blue/43), each becoming a separate CartItem line.

**Architecture:** Create a shared `PerUnitVariantSelector` React component that displays per-unit variant pickers when quantity >= 2. Integrate it into the default product page first. The backend already supports this — `CartController.add` creates separate `CartItem` rows when variants differ, so only frontend changes are needed.

**Tech Stack:** React, TypeScript, Tailwind CSS, Inertia.js

**Spec:** Approved in conversation — vendor wants customers to pick different variant combos per unit when ordering 2+ of the same product.

## Global Constraints

- No backend changes needed — `CartController.add` already creates separate lines for different variant combos
- Must work with the existing `addToCart(product, variants, quantity)` API from CartContext
- Must respect `store.require_variant_selection` setting
- Must handle custom input fields (`buyerInputFields`) alongside variants
- French UI strings (the app defaults to French)

## Review Focus

1. **Quantity reduced after variants filled** — if user selects qty=3 with 3 variant sets, then reduces to qty=2, the 3rd set must be discarded silently
2. **Product with no variants** — per-unit selector must not appear; standard quantity behavior preserved
3. **Stock validation** — if stock=3, user cannot select qty=4 even with per-unit mode
4. **Mixed mandatory/optional variant selection** — when `require_variant_selection` is false, per-unit selectors should still pre-fill defaults
5. **Single quantity** — when qty=1, the UI must behave exactly as before (no regression)

---

### Task 1: Create `PerUnitVariantSelector` component

**Files:**
- Create: `resources/js/components/store/PerUnitVariantSelector.tsx`

**Interfaces:**
- Consumes: `ProductVariant[]` (array of `{name, values}`), quantity, `require_variant_selection` flag
- Produces: `PerUnitVariantSelector` component with props:
  ```ts
  interface PerUnitVariantSelectorProps {
    variants: ProductVariant[];          // product's variant definitions
    quantity: number;                     // current quantity (>= 2)
    requireSelection: boolean;            // store.require_variant_selection
    onChange: (perUnit: Record<string, string>[]) => void;  // array of variant selections per unit
    onVariantImageChange?: (variantName: string, value: string) => void; // for image gallery sync
  }
  ```

- [ ] **Step 1: Create `PerUnitVariantSelector.tsx`**

Component renders a numbered list (Article 1, Article 2, ...) up to `quantity`. Each article shows the same variant picker UI (radio-style buttons for each variant group). State: `perUnitSelections: Record<string, string>[]` initialized to length=quantity, each entry pre-filled per `requireSelection` logic (empty if mandatory, first value if optional). When quantity changes, grow/shrink the array (keep existing selections, trim excess, add defaults for new). Call `onChange` on every selection change. Use Tailwind for card-style layout per unit.

- [ ] **Step 2: Verify component renders correctly in isolation**

Manually test by temporarily importing in `product.tsx` with hardcoded props.

- [ ] **Step 3: Commit**

```bash
git add resources/js/components/store/PerUnitVariantSelector.tsx
git commit -m "feat: add PerUnitVariantSelector component for per-unit variant picking"
```

---

### Task 2: Integrate into default product page

**Files:**
- Modify: `resources/js/pages/store/product.tsx`

**Interfaces:**
- Consumes: `PerUnitVariantSelector` from Task 1
- Produces: Updated product page with per-unit variant selection when qty >= 2

- [ ] **Step 1: Add state for per-unit mode**

In `ProductDetail`, add:
```ts
const [perUnitVariants, setPerUnitVariants] = useState<Record<string, string>[]>([]);
```

- [ ] **Step 2: Conditionally render `PerUnitVariantSelector`**

Below the existing variant selectors section: when `hasVariants && quantity >= 2`, render `PerUnitVariantSelector` and hide the single variant selector. When `quantity < 2` or `!hasVariants`, show the original single variant selector as-is.

- [ ] **Step 3: Update `handleAddToCart` to use per-unit variants**

Replace the current loop:
```ts
for (let i = 0; i < quantity; i++) {
  await addToCart(product, mergedVariants);
}
```
With:
```ts
if (hasVariants && quantity >= 2 && perUnitVariants.length > 0) {
  for (const unitVariants of perUnitVariants) {
    const merged = { ...unitVariants, ...customFieldInputs };
    await addToCart(product, merged);
  }
} else {
  await addToCart(product, mergedVariants, quantity);
}
```

- [ ] **Step 4: Update `allVariantsSelected` check for per-unit mode**

When in per-unit mode (qty >= 2 and hasVariants), validate that ALL units have all variants selected before enabling the add-to-cart button.

- [ ] **Step 5: Sync quantity changes with per-unit state**

When quantity changes via `handleQuantityChange`, if going from 1→2+, initialize `perUnitVariants` from current `selectedVariants` for unit 1 and defaults for unit 2+. If going from 2+→1, clear `perUnitVariants` and restore `selectedVariants`.

- [ ] **Step 6: Manual test**

Run `npm run dev`, navigate to a product with variants, set qty=2, verify two variant pickers appear, select different variants per unit, add to cart, verify 2 separate cart lines with correct variants.

- [ ] **Step 7: Commit**

```bash
git add resources/js/pages/store/product.tsx
git commit -m "feat: integrate per-unit variant selection on default product page"
```

---

### Task 3: Pass quantity to AddToCartButton for theme pages

**Files:**
- Modify: `resources/js/components/store/AddToCartButton.tsx`

**Interfaces:**
- Consumes: Existing `AddToCartButtonProps` with `quantity` prop
- Produces: Updated AddToCartButton that sends `quantity` correctly to `addToCart` in a single call (instead of theme pages sending qty=1 always)

- [ ] **Step 1: Update `handleClick` in `AddToCartButton`**

Currently passes `quantity` prop (default 1) to `addToCart`. This is correct — no loop needed here since theme pages use AddToCartButton directly. The per-unit feature for theme pages will be a separate follow-up. No changes needed here if `quantity` prop is already passed through. Verify it is.

- [ ] **Step 2: Commit (only if changes were needed)**

---

### Task 4: Push and verify

- [ ] **Step 1: Run build to check for TypeScript/compilation errors**

```bash
npx tsc --noEmit 2>&1 | head -30
npm run build 2>&1 | tail -20
```

- [ ] **Step 2: Push branch**

```bash
git push -u origin claude/trusting-mendel-35u848
```
