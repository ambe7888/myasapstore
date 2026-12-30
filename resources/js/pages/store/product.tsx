import React, { useState } from 'react';
import { appendVariantImages, getVariantImage } from '@/utils/variant-images';
import StickyBottomBar from '@/components/store/StickyBottomBar';
import BuyNowButton from '@/components/store/BuyNowButton';
import { Head, Link, usePage } from '@inertiajs/react';
import StoreLayout from '@/layouts/StoreLayout';
import { generateStoreUrl } from '@/utils/store-url-helper';
import storeTheme from '@/config/store-theme';

import { Star, ShoppingCart, Heart, Share2, ChevronRight, Minus, Plus, Check, Info } from 'lucide-react';
import ProductSlider from '@/components/store/ProductSlider';
import ImageGallery from '@/components/store/ImageGallery';
import { getImageUrl } from '@/utils/image-helper';
import { useCart } from '@/contexts/CartContext';
import AddToCartButton from '@/components/store/AddToCartButton';
import PerUnitVariantSelector from '@/components/store/PerUnitVariantSelector';
import { formatCurrency } from '@/utils/currency-formatter';
import { isCustomInputFields } from '@/utils/helpers';
import { toast } from '@/components/custom-toast';

interface ProductVariant {
  name: string;
  values: string[];
}

interface ProductImage {
  id: string;
  url: string;
}

interface ProductProps {
  product: {
    id: number;
    name: string;
    sku: string;
    description: string;
    specifications?: string;
    details?: string;
    price: number;
    sale_price?: number | null;
    stock: number;
    cover_image: string;
    images?: string;
    category?: { id: number; name: string };
    is_active: boolean;
    variants?: ProductVariant[];
    custom_fields?: Record<string, any>;
    reviews?: Array<{
      id: number;
      rating: number;
      title: string;
      content: string;
      customer_name: string;
      created_at: string;
      store_response?: string;
    }>;
    average_rating?: number;
    total_reviews?: number;
  };
  relatedProducts?: any[];
  store?: any;
  storeContent?: any;
  cartCount?: number;
  wishlistCount?: number;
  isLoggedIn?: boolean;
  customPages?: Array<{
    id: number;
    name: string;
    href: string;
  }>;
}

export default function ProductDetail({
  product,
  relatedProducts = [],
  store = {},
  storeContent,
  theme = 'default',
  cartCount = 0,
  wishlistCount = 0,
  isLoggedIn = false,
  customPages = [],
}: ProductProps & { theme?: string }) {
  // Always call hooks first to maintain hook order
  const { props } = usePage();
  const { addToCart } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [perUnitVariants, setPerUnitVariants] = useState<Record<string, string>[]>([]);
  const [customFieldInputs, setCustomFieldInputs] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState('description');
  const [reviewRating, setReviewRating] = useState(0);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewContent, setReviewContent] = useState('');
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [productReviews, setProductReviews] = useState(product.reviews || []);
  const [totalReviews, setTotalReviews] = useState(product.total_reviews || 0);
  const [averageRating, setAverageRating] = useState(product.average_rating || 0);
  const buttonsRef = React.useRef<HTMLDivElement>(null);

  // Parse variants safely
  const productVariants = React.useMemo(() => {
    if (!product || !product.variants) return [];
    if (Array.isArray(product.variants)) return product.variants;
    try {
      return JSON.parse(product.variants);
    } catch (error) {
      return [];
    }
  }, [product]);

  const hasVariants = productVariants && productVariants.length > 0;

  // Parse custom fields safely
  const customFields = React.useMemo(() => {
    if (!product || !product.custom_fields) return [];
    if (Array.isArray(product.custom_fields)) return product.custom_fields;
    if (typeof product.custom_fields === 'object') {
      return Object.entries(product.custom_fields).map(([key, value]) => ({
        name: key,
        value: value
      }));
    }
    try {
      const parsed = JSON.parse(product.custom_fields);
      if (Array.isArray(parsed)) return parsed;
      if (typeof parsed === 'object') {
        return Object.entries(parsed).map(([key, value]) => ({
          name: key,
          value: value
        }));
      }
    } catch (e) {}
    return [];
  }, [product]);

  // Re-initialize selected variants when product opens
  React.useEffect(() => {
    if (productVariants && productVariants.length > 0) {
      const initial: { [key: string]: string } = {};
      const isMandatory = store?.require_variant_selection !== false;

      productVariants.forEach((v: any) => {
        if (!isMandatory && v.values && v.values.length > 0) {
          initial[v.name] = v.values[0];
        }
      });
      setSelectedVariants(initial);
    }
  }, [product?.id, store?.require_variant_selection]);
  
  // Get theme-specific components
  const actualTheme = store?.theme || theme;
  
  React.useEffect(() => {
    if (product && typeof window !== 'undefined' && (window as any).fbq) {
      (window as any).fbq('track', 'ViewContent', {
        content_name: product.name,
        content_ids: [product.id.toString()],
        content_type: 'product',
        value: Number(product.sale_price || product.price || 0),
        currency: store?.storeSettings?.currency || 'MAD'
      });
    }
  }, [product?.id]);

  // Use dynamic imports for theme-specific product detail pages to avoid circular dependencies
  const [ThemeProductDetailPage, setThemeProductDetailPage] = React.useState<React.ComponentType<any> | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  
  React.useEffect(() => {
    const loadThemeProductDetailPage = async () => {
      if (actualTheme === 'default' || actualTheme === 'home-accessories') {
        setThemeProductDetailPage(null);
        setIsLoading(false);
        return;
      }
      
      try {
        let productDetailPageModule;
        switch (actualTheme) {
          case 'beauty-cosmetics':
            productDetailPageModule = await import('@/pages/store/beauty-cosmetics/BeautyProductDetail');
            break;
          case 'fashion':
            productDetailPageModule = await import('@/pages/store/fashion/FashionProductDetail');
            break;
          case 'electronics':
            productDetailPageModule = await import('@/pages/store/electronics/ElectronicsProductDetail');
            break;
          case 'jewelry':
            productDetailPageModule = await import('@/pages/store/jewelry/JewelryProductDetail');
            break;
          case 'watches':
            productDetailPageModule = await import('@/pages/store/watches/WatchesProductDetail');
            break;
          case 'furniture-interior':
            productDetailPageModule = await import('@/pages/store/furniture-interior/FurnitureProductDetail');
            break;
          case 'cars-automotive':
            productDetailPageModule = await import('@/pages/store/cars-automotive/CarsProductDetail');
            break;
          case 'baby-kids':
            productDetailPageModule = await import('@/pages/store/baby-kids/BabyKidsProductDetail');
            break;
          case 'perfume-fragrances':
            productDetailPageModule = await import('@/pages/store/perfume-fragrances/PerfumeProductDetail');
            break;
          default:
            setThemeProductDetailPage(null);
            setIsLoading(false);
            return;
        }
        setThemeProductDetailPage(() => productDetailPageModule.default);
      } catch (error) {
        console.error('Failed to load theme product detail page:', error);
        setThemeProductDetailPage(null);
      } finally {
        setIsLoading(false);
      }
    };
    
    loadThemeProductDetailPage();
  }, [actualTheme]);
  
  // Show loading or wait for theme to load
  if (isLoading) {
    return null;
  }
  
  // If theme has a specific product detail page, use it
  if (ThemeProductDetailPage) {
    return (
      <ThemeProductDetailPage
        product={product}
        store={store}
        storeContent={storeContent}
        relatedProducts={relatedProducts}
        customPages={customPages}
        cartCount={cartCount}
        wishlistCount={wishlistCount}
        isLoggedIn={isLoggedIn}
      />
    );
  }
  
  // Default product detail page implementation
  const storeSettings = props.storeSettings || {};
  const currencies = props.currencies || [];
  const storeSlug = props.store?.slug || props.theme || 'home-accessories';
  // Parse images from comma-separated string and ensure cover image is included
  const baseProductImages: ProductImage[] = (() => {
    let images: ProductImage[] = [];

    // Add cover image first if it exists
    if (product.cover_image) {
      images.push({ id: '0', url: product.cover_image });
    }

    // Parse additional images if they exist (comma-separated)
    if (product.images) {
      const imageUrls = product.images.split(',').map(url => url.trim()).filter(url => url);
      imageUrls.forEach((url, index) => {
        // Avoid duplicates with cover image
        if (url !== product.cover_image) {
          images.push({ id: (index + 1).toString(), url });
        }
      });
    }

    // Fallback to placeholder if no images
    if (images.length === 0) {
      images.push({ id: '1', url: `https://placehold.co/600x600?text=${encodeURIComponent(product.name)}` });
    }

    return images;
  })();
  const productImages: ProductImage[] = (() => {
    const extraUrls = appendVariantImages(baseProductImages.map(img => img.url), product.variants).slice(baseProductImages.length);
    return [...baseProductImages, ...extraUrls.map((url, i) => ({ id: `variant-${i}`, url }))];
  })();

  const isOnSale = product.sale_price && product.sale_price < product.price;
  const isInStock = product.stock > 0 && product.is_active;
  const buyerInputFields = customFields.filter(f => isCustomInputFields(f.value).isInput);
  const hasBuyerInputFields = buyerInputFields.length > 0;
  const staticCustomFields = customFields.filter(f => !isCustomInputFields(f.value).isInput);
  const hasCustomFields = staticCustomFields.length > 0;

  // Per-unit mode: quantity >= 2 and product has variants
  const isPerUnitMode = hasVariants && quantity >= 2;

  // Check if all required variants are selected
  const allVariantsSelected = store?.require_variant_selection === false || !hasVariants ||
    (isPerUnitMode
      ? perUnitVariants.length === quantity && perUnitVariants.every(unit =>
          productVariants.every(variant => unit[variant.name]))
      : productVariants && productVariants.every(variant => selectedVariants[variant.name]));

  const mergedVariants = {
    ...(hasVariants ? selectedVariants : {}),
    ...customFieldInputs
  };

  const handleQuantityChange = (value: number) => {
    if (value < 1) return;
    if (product.stock && value > product.stock) return;
    setQuantity(value);
  };

  const handleVariantChange = (variantName: string, value: string) => {
    const variantImage = getVariantImage(product.variants, variantName, value);
    if (variantImage) {
      const variantImageIndex = productImages.findIndex(img => img.url === variantImage);
      if (variantImageIndex >= 0) setSelectedImageIndex(variantImageIndex);
    }
    setSelectedVariants(prev => ({
      ...prev,
      [variantName]: value
    }));
  };

  const handleAddToCart = async () => {
    if (!isInStock) return;
    
    if (store?.require_variant_selection !== false && !allVariantsSelected) {
      alert('Veuillez sélectionner toutes les options avant l\'ajout au panier.');
      return;
    }

    // Validate custom input fields
    for (const field of buyerInputFields) {
      const { isRequired } = isCustomInputFields(field.value);
      if (isRequired && !customFieldInputs[field.name]?.trim()) {
        alert(`Le champ "${field.name}" est obligatoire.`);
        return;
      }
    }

    setIsAddingToCart(true);
    try {
      if (isPerUnitMode && perUnitVariants.length > 0) {
        for (const unitVariants of perUnitVariants) {
          const merged = { ...unitVariants, ...customFieldInputs };
          await addToCart(product, merged);
        }
      } else {
        await addToCart(product, mergedVariants, quantity);
      }
      toast.success('Produit ajouté au panier avec succès !');
    } catch (error) {
      console.error("Échec de l'ajout au panier :", error);
      toast.error('Erreur lors de l\'ajout au panier. Veuillez réessayer.');
    } finally {
      setIsAddingToCart(false);
    }
  };

  const handleAddToWishlist = () => {
    // Here you would implement the actual add to wishlist functionality
    console.log('Adding to wishlist:', product);
  };

  // Enhanced image URL helper
  const getProductImageUrl = (path: string): string => {
    if (!path) return `https://placehold.co/600x600?text=${encodeURIComponent(product.name)}`;

    // If it's already an absolute URL, return as is
    if (path.startsWith('http')) {
      return path;
    }

    // Use the image helper for proper URL construction
    return getImageUrl(path);
  };

  return (
    <>
      <Head title={`${product.name} - ${store.name || storeTheme.store.name}`}>
        <meta name="description" content={product.description ? product.description.substring(0, 160) : `Achetez ${product.name} sur ${store.name || 'Boutique'}.`} />
        <meta name="keywords" content={`${product.name}, ${store.name || 'boutique'}, achat, en ligne, ecommerce`} />
        <meta property="og:title" content={`${product.name} - ${store.name || storeTheme.store.name}`} />
        <meta property="og:description" content={product.description ? product.description.substring(0, 160) : `Achetez ${product.name} sur ${store.name || 'Boutique'}.`} />
        {product.cover_image && <meta property="og:image" content={getImageUrl(product.cover_image)} />}
        <meta property="og:type" content="product" />
      </Head>

      <StoreLayout
        storeName={store.name || storeTheme.store.name}
        logo={store.logo || storeTheme.store.logo}
        cartCount={cartCount}
        wishlistCount={wishlistCount}
        isLoggedIn={isLoggedIn}
        customPages={customPages}
        storeContent={storeContent}
        storeId={store.id || 1}
        theme={store.theme || theme}
      >
        {/* Breadcrumb */}
        <div className="bg-gray-50 py-4 store-breadcrumb">
          <div className="container mx-auto px-4">
            <div className="flex items-center text-sm">
              <Link href={generateStoreUrl('store.home', store)} className="text-gray-500 hover:text-primary">Accueil</Link>
              <ChevronRight className="h-4 w-4 mx-2 text-gray-400" />
              {product.category && (
                <>
                  <Link href={generateStoreUrl('store.products', store, { category: product.category.id })} className="text-gray-500 hover:text-primary">
                    {product.category.name}
                  </Link>
                  <ChevronRight className="h-4 w-4 mx-2 text-gray-400" />
                </>
              )}
              <span className="text-gray-800 font-medium">{product.name}</span>
            </div>
          </div>
        </div>

        {/* Product Detail Section */}
        <section className="py-12">
          <div className="container mx-auto px-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
              {/* Product Images */}
              <div className="md:sticky md:top-24 h-fit">
                <div className="bg-white rounded-xl overflow-hidden shadow-md">
                  <ImageGallery images={productImages.map(img => getProductImageUrl(img.url))} selectedIndex={selectedImageIndex} />
                </div>
              </div>

              {/* Product Info */}
              <div>
                {/* Category */}
                {product.category && (
                  <Link
                    href={generateStoreUrl('store.products', store, { category: product.category.id })}
                    className="inline-block text-sm text-primary mb-2"
                  >
                    {product.category.name}
                  </Link>
                )}

                {/* Product Name */}
                <h1 className="text-3xl font-bold mb-4">{product.name}</h1>

                {/* Rating */}
                {totalReviews > 0 && (
                  <div className="flex items-center mb-4">
                    <div className="flex">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const rating = averageRating || 0;
                        return (
                          <Star
                            key={star}
                            className={`h-5 w-5 ${star <= Math.floor(Number(rating)) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`}
                          />
                        );
                      })}
                    </div>
                    <span className="text-sm text-gray-500 ml-2">
                      ({Number(averageRating || 0).toFixed(1)}) - {totalReviews || 0} avis
                    </span>
                  </div>
                )}

                {/* Price */}
                <div className="mb-6">
                  {isOnSale ? (
                    <div className="flex items-center">
                      <span className="text-2xl font-bold text-primary">{formatCurrency(product.sale_price || 0, storeSettings, currencies)}</span>
                      <span className="text-gray-500 text-lg line-through ml-3">{formatCurrency(product.price, storeSettings, currencies)}</span>
                      <span className="ml-3 bg-primary/10 text-primary text-sm px-2 py-1 rounded">
                        -{Math.round(((product.price - (product.sale_price || 0)) / product.price) * 100)}%
                      </span>
                    </div>
                  ) : (
                    <span className="text-2xl font-bold">{formatCurrency(product.price, storeSettings, currencies)}</span>
                  )}
                </div>

                {/* Stock Status */}
                <div className="mb-6 flex items-center">
                  {isInStock ? (
                    <div className="flex items-center text-green-600">
                      <Check className="h-5 w-5 mr-2" />
                      <span>En stock ({product.stock} {product.stock > 1 ? 'disponibles' : 'disponible'})</span>
                    </div>
                  ) : (
                    <div className="flex items-center text-red-500">
                      <Info className="h-5 w-5 mr-2" />
                      <span>Rupture de stock</span>
                    </div>
                  )}
                </div>

                {/* SKU */}
                {product.sku && (
                  <div className="mb-6 text-sm text-gray-500">
                    SKU: {product.sku}
                  </div>
                )}

                {/* Variants — single selector when qty=1, per-unit when qty>=2 */}
                {hasVariants && productVariants && !isPerUnitMode && (
                  <div className="mb-6 space-y-4">
                    {productVariants.map((variant) => (
                      <div key={variant.name}>
                        <h3 className="text-sm font-medium mb-2">{variant.name}</h3>
                        <div className="flex flex-wrap gap-2">
                          {variant.values.map((value) => (
                            <button
                              key={value}
                              onClick={() => handleVariantChange(variant.name, value)}
                              className={`px-4 py-2 border rounded-md text-sm ${selectedVariants[variant.name] === value
                                  ? 'border-primary bg-primary/10 text-primary'
                                  : 'border-gray-300 hover:border-primary'
                                }`}
                            >
                              {value}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {isPerUnitMode && (
                  <div className="mb-6">
                    <PerUnitVariantSelector productName={product.name}
                      variants={productVariants}
                      quantity={quantity}
                      requireSelection={store?.require_variant_selection !== false}
                      onChange={setPerUnitVariants}
                      onVariantImageChange={(name, value) => handleVariantChange(name, value)}
                    />
                  </div>
                )}

                {/* Custom fields */}
                {hasBuyerInputFields && (
                  <div className="mb-6 space-y-4">
                    {buyerInputFields.map((field) => {
                      const { isRequired } = isCustomInputFields(field.value);
                      return (
                        <div key={field.name} className="flex flex-col gap-1">
                          <label className="text-sm font-medium">
                            {field.name} {isRequired && <span className="text-red-500">*</span>}
                          </label>
                          <input
                            type="text"
                            value={customFieldInputs[field.name] || ''}
                            onChange={(e) => setCustomFieldInputs(prev => ({ ...prev, [field.name]: e.target.value }))}
                            placeholder={`Saisir ${field.name}...`}
                            className="w-full px-4 py-2 border border-gray-300 rounded-md text-sm outline-none focus:border-primary"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quantity */}
                <div className="mb-6">
                  <h3 className="text-sm font-medium mb-2">Quantité</h3>
                  <div className="flex items-center">
                    <button
                      onClick={() => handleQuantityChange(quantity - 1)}
                      className="p-2 border border-gray-300 rounded-l-md hover:bg-gray-100"
                      disabled={quantity <= 1}
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      type="number"
                      value={quantity}
                      onChange={(e) => handleQuantityChange(parseInt(e.target.value))}
                      className="w-16 text-center border-t border-b border-gray-300 py-2 focus:outline-none"
                    />
                    <button
                      onClick={() => handleQuantityChange(quantity + 1)}
                      className="p-2 border border-gray-300 rounded-r-md hover:bg-gray-100"
                      disabled={product.stock !== null && quantity >= product.stock}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Add to Cart & Wishlist */}
                <div ref={buttonsRef} className="flex flex-wrap gap-4 mb-8 items-center w-full">
                  <div className="flex-1">
                    <AddToCartButton
                      product={{...product, variants: mergedVariants}}
                      storeSlug={storeSlug}
                      store={store}
                      className="w-full h-12 rounded-lg text-sm font-semibold transition-all duration-300 bg-primary text-white hover:bg-blue-700 flex items-center justify-center"
                      isShowOption={false}
                    />
                  </div>
                  <div className="flex-1">
                    <BuyNowButton
                      product={product}
                      selectedVariants={mergedVariants}
                      store={store}
                      className="w-full h-12 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-all shadow-md flex items-center justify-center"
                      quantity={quantity}
                    />
                  </div>

                  <button
                    onClick={handleAddToWishlist}
                    className="p-3 border border-gray-300 rounded-lg hover:bg-gray-50 h-12 flex items-center justify-center"
                    aria-label="Ajouter aux favoris"
                  >
                    <Heart className="h-5 w-5 text-gray-600" />
                  </button>

                  <button
                    className="p-3 border border-gray-300 rounded-lg hover:bg-gray-50 h-12 flex items-center justify-center"
                    aria-label="Partager le produit"
                  >
                    <Share2 className="h-5 w-5 text-gray-600" />
                  </button>
                </div>

                <StickyBottomBar targetRef={buttonsRef}>
                  <div className="flex flex-col gap-2 w-full">
                    {/* Floating Variants selection */}
                    {hasVariants && productVariants && (
                      <div className="flex flex-wrap gap-2 items-center bg-gray-50 dark:bg-slate-800 p-2 rounded-xl border border-gray-200 dark:border-slate-700 max-h-[100px] overflow-y-auto w-full justify-between">
                        <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Options :</span>
                        <div className="flex flex-wrap gap-2">
                          {productVariants.map((variant) => (
                            <div key={variant.name} className="flex items-center gap-1">
                              <span className="text-[10px] font-semibold text-gray-600 dark:text-gray-300">{variant.name}:</span>
                              <select
                                value={selectedVariants[variant.name] || ''}
                                onChange={(e) => handleVariantChange(variant.name, e.target.value)}
                                className="px-2 py-0.5 text-[10px] rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-slate-900 text-gray-800 dark:text-white outline-none"
                              >
                                {store?.require_variant_selection !== false && (
                                  <option value="">-- Choisir --</option>
                                )}
                                {variant.values.map((val) => (
                                  <option key={val} value={val}>{val}</option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    <div className="flex gap-2 w-full">
                      <div className="flex-1">
                        <AddToCartButton
                          product={{...product, variants: mergedVariants}}
                          storeSlug={storeSlug}
                          store={store}
                          className="w-full h-12 rounded-lg text-sm font-semibold transition-all duration-300 bg-primary text-white hover:bg-blue-700 flex items-center justify-center"
                          isShowOption={false}
                        />
                      </div>
                      <div className="flex-1">
                        <BuyNowButton
                          product={product}
                          selectedVariants={mergedVariants}
                          store={store}
                          className="w-full h-12 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-all shadow-md flex items-center justify-center"
                          quantity={quantity}
                          isShowOption={false}
                        />
                      </div>
                    </div>
                  </div>
                </StickyBottomBar>

                {/* Product Tabs */}
                <div className="border-t border-gray-200 pt-8">
                  <div className="flex border-b border-gray-200">
                    <button
                      onClick={() => setActiveTab('description')}
                      className={`pb-4 px-4 text-sm font-medium ${activeTab === 'description'
                          ? 'border-b-2 border-primary text-primary'
                          : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >Description</button>
                    {product.specifications && (
                      <button
                        onClick={() => setActiveTab('specifications')}
                        className={`pb-4 px-4 text-sm font-medium ${activeTab === 'specifications'
                            ? 'border-b-2 border-primary text-primary'
                            : 'text-gray-500 hover:text-gray-700'
                          }`}
                      >
                        Spécifications
                      </button>
                    )}
                    {product.details && (
                      <button
                        onClick={() => setActiveTab('details')}
                        className={`pb-4 px-4 text-sm font-medium ${activeTab === 'details'
                            ? 'border-b-2 border-primary text-primary'
                            : 'text-gray-500 hover:text-gray-700'
                          }`}
                      >
                        Détails supplémentaires
                      </button>
                    )}
                    {hasCustomFields && (
                      <button
                        onClick={() => setActiveTab('advanced')}
                        className={`pb-4 px-4 text-sm font-medium ${activeTab === 'advanced'
                            ? 'border-b-2 border-primary text-primary'
                            : 'text-gray-500 hover:text-gray-700'
                          }`}
                      >
                        Informations avancées
                      </button>
                    )}
                    <button
                      onClick={() => setActiveTab('reviews')}
                      className={`pb-4 px-4 text-sm font-medium ${activeTab === 'reviews'
                          ? 'border-b-2 border-primary text-primary'
                          : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >
                      Avis ({totalReviews})
                    </button>
                  </div>

                  <div className="py-6">
                    {activeTab === 'description' && (
                      <div className="prose max-w-none max-h-80 overflow-y-auto" dangerouslySetInnerHTML={{ __html: product.description || '' }} />
                    )}

                    {activeTab === 'specifications' && product.specifications && (
                      <div className="prose max-w-none max-h-80 overflow-y-auto" dangerouslySetInnerHTML={{ __html: product.specifications }} />
                    )}

                    {activeTab === 'details' && product.details && (
                      <div className="prose max-w-none max-h-80 overflow-y-auto" dangerouslySetInnerHTML={{ __html: product.details }} />
                    )}

                    {activeTab === 'advanced' && hasCustomFields && (
                      <div className="space-y-6 max-h-80 overflow-y-auto">
                        <div>
                          <h3 className="text-lg font-semibold text-gray-900 mb-2">Informations détaillées du produit</h3>
                          <p className="text-sm text-gray-600 mb-6">Caractéristiques supplémentaires du produit</p>
                        </div>
                        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                          <div className="divide-y divide-gray-200">
                            {staticCustomFields.map((field, index) => (
                              <div key={index} className="px-6 py-4 hover:bg-gray-50 transition-colors">
                                <div className="flex flex-col sm:flex-row sm:items-center">
                                  <dt className="text-sm font-medium text-gray-900 sm:w-1/3 mb-1 sm:mb-0">
                                    {field.name || field.label || `Field ${index + 1}`}
                                  </dt>
                                  <dd className="text-sm text-gray-700 sm:w-2/3">
                                    {typeof field.value === 'object' ? JSON.stringify(field.value) : (field.value || 'N/A')}
                                  </dd>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {activeTab === 'reviews' && (
                      <div>
                        <div className="mb-8">
                          <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center">
                              <div className="flex mr-4">
                                {[1, 2, 3, 4, 5].map((star) => {
                                  const rating = averageRating || 0;
                                  return (
                                    <Star
                                      key={star}
                                      className={`h-5 w-5 ${star <= Math.floor(Number(rating)) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`}
                                    />
                                  );
                                })}
                              </div>
                              <span className="text-sm font-medium">Basé sur {totalReviews} avis</span>
                            </div>

                            <button
                              onClick={() => {
                                if (!isLoggedIn) {
                                  window.location.href = generateStoreUrl('store.login', store);
                                  return;
                                }
                                setShowReviewModal(true);
                              }}
                              className="px-4 py-2 bg-primary text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
                            >
                              Donner votre avis
                            </button>
                          </div>

                          {/* Dynamic reviews */}
                          <div className="space-y-6 max-h-80 overflow-y-auto">
                            {productReviews && productReviews.length > 0 ? (
                              productReviews.map((review) => (
                                <div key={review.id} className="border-b border-gray-200 pb-6">
                                  <div className="flex items-center mb-2">
                                    <div className="flex">
                                      {[1, 2, 3, 4, 5].map((star) => (
                                        <Star
                                          key={star}
                                          className={`h-4 w-4 ${star <= review.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`}
                                        />
                                      ))}
                                    </div>
                                    <span className="ml-2 text-sm font-medium">{review.customer_name}</span>
                                    <span className="ml-auto text-sm text-gray-500">{review.created_at}</span>
                                  </div>
                                  <h4 className="font-medium mb-2">{review.title}</h4>
                                  <p className="text-gray-600 mb-3">{review.content}</p>
                                  {review.store_response && (
                                    <div className="bg-blue-50 border-l-4 border-blue-400 p-3 mt-3">
                                      <div className="flex items-center mb-1">
                                        <span className="text-sm font-medium text-blue-800">Réponse de la boutique :</span>
                                      </div>
                                      <p className="text-sm text-blue-700">{review.store_response}</p>
                                    </div>
                                  )}
                                </div>
                              ))
                            ) : (
                              <div className="text-center py-8">
                                <p className="text-gray-500">Aucun avis pour le moment. Soyez le premier à donner votre avis sur ce produit !</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <div className="bg-gray-50">
            <ProductSlider
              title="Produits similaires"
              subtitle="Vous pourriez aussi aimer ces produits"
              products={relatedProducts}
              viewAllLink={generateStoreUrl('store.products', store)}
              viewAllText="Voir tous les produits"
              storeSettings={storeSettings}
              currencies={currencies}
            />
          </div>
        )}
      </StoreLayout>

      {/* Review Modal */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
            {/* Background overlay */}
            <div className="fixed inset-0 transition-opacity" aria-hidden="true">
              <div className="absolute inset-0 bg-gray-500 opacity-75" onClick={() => setShowReviewModal(false)}></div>
            </div>

            {/* Modal panel */}
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="sm:flex sm:items-start">
                  <div className="mt-3 text-center sm:mt-0 sm:text-left w-full">
                    <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">Donner votre avis</h3>

                    <form className="space-y-4" onSubmit={async (e) => {
                      e.preventDefault();
                      if (reviewRating === 0) {
                        toast.error('Veuillez sélectionner une note');
                        return;
                      }



                      setIsSubmittingReview(true);
                      try {
                        const response = await fetch(route('api.reviews.store'), {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                          },
                          body: JSON.stringify({
                            product_id: product.id,
                            rating: reviewRating,
                            title: reviewTitle,
                            content: reviewContent
                          })
                        });

                        const data = await response.json();
                        
                        if (data.success) {
                          toast.success('Merci pour votre avis ! Votre avis a été envoyé avec succès.');
                          
                          // Add new review to state
                          const newReview = {
                            id: Date.now(),
                            rating: reviewRating,
                            title: reviewTitle,
                            content: reviewContent,
                            customer_name: data.review?.customer_name || props.auth?.user?.name || "Anonyme",
                            created_at: "À l'instant",
                            store_response: null
                          };
                          
                          setProductReviews(prev => {
                            const updatedReviews = [newReview, ...prev];
                            const totalRating = updatedReviews.reduce((sum, review) => sum + review.rating, 0);
                            const newAverage = totalRating / updatedReviews.length;
                            setAverageRating(newAverage);
                            return updatedReviews;
                          });
                          setTotalReviews(prev => prev + 1);
                          
                          setReviewRating(0);
                          setReviewTitle('');
                          setReviewContent('');
                          setShowReviewModal(false);
                        } else {
                          toast.error(data.message || "Échec de l'envoi de l'avis");
                        }
                      } catch (error) {
                        console.error("Erreur lors de l'envoi de l'avis :", error);
                        toast.error("Échec de l'envoi de l'avis. Veuillez réessayer.");
                      } finally {
                        setIsSubmittingReview(false);
                      }
                    }}>
                      {/* Rating */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Votre note *</label>
                        <div className="flex">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              className="p-1 focus:outline-none"
                              onClick={() => setReviewRating(star)}
                            >
                              <Star
                                className={`h-6 w-6 ${star <= reviewRating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300 hover:text-yellow-400 hover:fill-yellow-400'}`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Review Title */}
                      <div>
                        <label htmlFor="review-title" className="block text-sm font-medium text-gray-700 mb-1">Titre de l'avis *</label>
                        <input
                          type="text"
                          id="review-title"
                          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary"
                          placeholder="Donnez un titre à votre avis"
                          value={reviewTitle}
                          onChange={(e) => setReviewTitle(e.target.value)}
                          required
                        />
                      </div>

                      {/* Review Content */}
                      <div>
                        <label htmlFor="review-content" className="block text-sm font-medium text-gray-700 mb-1">Votre avis *</label>
                        <textarea
                          id="review-content"
                          rows={4}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary"
                          placeholder="Écrivez votre avis ici"
                          value={reviewContent}
                          onChange={(e) => setReviewContent(e.target.value)}
                          required
                        ></textarea>
                      </div>

                      {/* Action Buttons */}
                      <div className="mt-5 sm:mt-4 sm:flex sm:flex-row-reverse">
                        <button
                          type="submit"
                          disabled={isSubmittingReview}
                          className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary text-base font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {isSubmittingReview ? "Envoi en cours..." : "Envoyer l'avis"}
                        </button>
                        <button
                          type="button"
                          className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary sm:mt-0 sm:w-auto sm:text-sm"
                          onClick={() => setShowReviewModal(false)}
                        >
                          Annuler
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}