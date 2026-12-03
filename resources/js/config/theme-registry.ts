import React from 'react';

// Theme components are loaded on demand: a store only downloads its own theme
// (before, every visitor downloaded all 10 themes, ~380 KB of JavaScript).
// StoreLayout wraps the page and footer in <Suspense> while the theme file arrives.
const themePart = (load: () => Promise<any>, name: string) =>
  React.lazy(() => load().then((m) => ({ default: m[name] })));

// Default components
import HeroSection from '@/components/store/HeroSectionFixed';
import CategorySection from '@/components/store/CategorySection';
import FeaturedProductsSection from '@/components/store/FeaturedProductsSection';
import NewsletterSection from '@/components/store/NewsletterSection';
import TrendingProductsSection from '@/components/store/TrendingProductsSection';
import BrandLogoSlider from '@/components/store/BrandLogoSlider';
import InfoBoxesSection from '@/components/store/InfoBoxesSection';
import BlogSection from '@/components/store/BlogSection';
import Footer from '@/components/store/FooterFixed';

// Default pages
import ProductDetailPage from '@/pages/store/product';
import ProductListingPage from '@/pages/store/products';

// Home Accessories components
import HomeAccessoriesCTASection from '@/components/store/HomeAccessoriesCTASection';

// Fashion components
const load_fashion = () => import('@/components/store/fashion');
const FashionHeroSection = themePart(load_fashion, 'FashionHeroSection');
const FashionCategorySection = themePart(load_fashion, 'FashionCategorySection');
const FashionNewsletterSection = themePart(load_fashion, 'FashionNewsletterSection');
const FashionFeaturedProductsSection = themePart(load_fashion, 'FashionFeaturedProductsSection');
const FashionTrendingProductsSection = themePart(load_fashion, 'FashionTrendingProductsSection');
const FashionCTASection = themePart(load_fashion, 'FashionCTASection');
const FashionBrandLogoSlider = themePart(load_fashion, 'FashionBrandLogoSlider');
const FashionBlogSection = themePart(load_fashion, 'FashionBlogSection');
const FashionFooter = themePart(load_fashion, 'FashionFooter');

// Electronics components
const load_electronics = () => import('@/components/store/electronics');
const ElectronicsHeroSection = themePart(load_electronics, 'ElectronicsHeroSection');
const ElectronicsCategorySection = themePart(load_electronics, 'ElectronicsCategorySection');
const ElectronicsNewsletterSection = themePart(load_electronics, 'ElectronicsNewsletterSection');
const ElectronicsFeaturedProductsSection = themePart(load_electronics, 'ElectronicsFeaturedProductsSection');
const ElectronicsTrendingProductsSection = themePart(load_electronics, 'ElectronicsTrendingProductsSection');
const ElectronicsCTASection = themePart(load_electronics, 'ElectronicsCTASection');
const ElectronicsBrandLogoSlider = themePart(load_electronics, 'ElectronicsBrandLogoSlider');
const ElectronicsBlogSection = themePart(load_electronics, 'ElectronicsBlogSection');
const ElectronicsFooter = themePart(load_electronics, 'ElectronicsFooter');

// Beauty & Cosmetics components
const load_beauty_cosmetics = () => import('@/components/store/beauty-cosmetics');
const BeautyHeroSection = themePart(load_beauty_cosmetics, 'BeautyHeroSection');
const BeautyCategorySection = themePart(load_beauty_cosmetics, 'BeautyCategorySection');
const BeautyNewsletterSection = themePart(load_beauty_cosmetics, 'BeautyNewsletterSection');
const BeautyFeaturedProductsSection = themePart(load_beauty_cosmetics, 'BeautyFeaturedProductsSection');
const BeautyTrendingProductsSection = themePart(load_beauty_cosmetics, 'BeautyTrendingProductsSection');
const BeautyCTASection = themePart(load_beauty_cosmetics, 'BeautyCTASection');
const BeautyBrandLogoSlider = themePart(load_beauty_cosmetics, 'BeautyBrandLogoSlider');
const BeautyBlogSection = themePart(load_beauty_cosmetics, 'BeautyBlogSection');
const BeautyFooter = themePart(load_beauty_cosmetics, 'BeautyFooter');

// Jewelry components
const load_jewelry = () => import('@/components/store/jewelry');
const JewelryHeroSection = themePart(load_jewelry, 'JewelryHeroSection');
const JewelryCategorySection = themePart(load_jewelry, 'JewelryCategorySection');
const JewelryNewsletterSection = themePart(load_jewelry, 'JewelryNewsletterSection');
const JewelryFeaturedProductsSection = themePart(load_jewelry, 'JewelryFeaturedProductsSection');
const JewelryTrendingProductsSection = themePart(load_jewelry, 'JewelryTrendingProductsSection');
const JewelryCTASection = themePart(load_jewelry, 'JewelryCTASection');
const JewelryBrandLogoSlider = themePart(load_jewelry, 'JewelryBrandLogoSlider');
const JewelryBlogSection = themePart(load_jewelry, 'JewelryBlogSection');
const JewelryFooter = themePart(load_jewelry, 'JewelryFooter');

// Watches components
const load_watches = () => import('@/components/store/watches');
const WatchesHeroSection = themePart(load_watches, 'WatchesHeroSection');
const WatchesCategorySection = themePart(load_watches, 'WatchesCategorySection');
const WatchesNewsletterSection = themePart(load_watches, 'WatchesNewsletterSection');
const WatchesFeaturedProductsSection = themePart(load_watches, 'WatchesFeaturedProductsSection');
const WatchesTrendingProductsSection = themePart(load_watches, 'WatchesTrendingProductsSection');
const WatchesCTASection = themePart(load_watches, 'WatchesCTASection');
const WatchesBrandLogoSlider = themePart(load_watches, 'WatchesBrandLogoSlider');
const WatchesBlogSection = themePart(load_watches, 'WatchesBlogSection');
const WatchesFooter = themePart(load_watches, 'WatchesFooter');

// Furniture & Interior components
const load_furniture_interior = () => import('@/components/store/furniture-interior');
const FurnitureHeroSection = themePart(load_furniture_interior, 'FurnitureHeroSection');
const FurnitureCategorySection = themePart(load_furniture_interior, 'FurnitureCategorySection');
const FurnitureNewsletterSection = themePart(load_furniture_interior, 'FurnitureNewsletterSection');
const FurnitureFeaturedProductsSection = themePart(load_furniture_interior, 'FurnitureFeaturedProductsSection');
const FurnitureTrendingProductsSection = themePart(load_furniture_interior, 'FurnitureTrendingProductsSection');
const FurnitureCTASection = themePart(load_furniture_interior, 'FurnitureCTASection');
const FurnitureBrandLogoSlider = themePart(load_furniture_interior, 'FurnitureBrandLogoSlider');
const FurnitureBlogSection = themePart(load_furniture_interior, 'FurnitureBlogSection');
const FurnitureFooter = themePart(load_furniture_interior, 'FurnitureFooter');

// Cars & Automotive components
const load_cars_automotive = () => import('@/components/store/cars-automotive');
const CarsHeroSection = themePart(load_cars_automotive, 'CarsHeroSection');
const CarsCategorySection = themePart(load_cars_automotive, 'CarsCategorySection');
const CarsNewsletterSection = themePart(load_cars_automotive, 'CarsNewsletterSection');
const CarsFeaturedProductsSection = themePart(load_cars_automotive, 'CarsFeaturedProductsSection');
const CarsTrendingProductsSection = themePart(load_cars_automotive, 'CarsTrendingProductsSection');
const CarsCTASection = themePart(load_cars_automotive, 'CarsCTASection');
const CarsBrandLogoSlider = themePart(load_cars_automotive, 'CarsBrandLogoSlider');
const CarsBlogSection = themePart(load_cars_automotive, 'CarsBlogSection');
const CarsFooter = themePart(load_cars_automotive, 'CarsFooter');

// Baby & Kids components
const load_baby_kids = () => import('@/components/store/baby-kids');
const BabyKidsHeroSection = themePart(load_baby_kids, 'BabyKidsHeroSection');
const BabyKidsCategorySection = themePart(load_baby_kids, 'BabyKidsCategorySection');
const BabyKidsNewsletterSection = themePart(load_baby_kids, 'BabyKidsNewsletterSection');
const BabyKidsFeaturedProductsSection = themePart(load_baby_kids, 'BabyKidsFeaturedProductsSection');
const BabyKidsTrendingProductsSection = themePart(load_baby_kids, 'BabyKidsTrendingProductsSection');
const BabyKidsCTASection = themePart(load_baby_kids, 'BabyKidsCTASection');
const BabyKidsBrandLogoSlider = themePart(load_baby_kids, 'BabyKidsBrandLogoSlider');
const BabyKidsBlogSection = themePart(load_baby_kids, 'BabyKidsBlogSection');
const BabyKidsFooter = themePart(load_baby_kids, 'BabyKidsFooter');
const BabyKidsLoginPage = themePart(load_baby_kids, 'BabyKidsLoginPage');
const BabyKidsRegisterPage = themePart(load_baby_kids, 'BabyKidsRegisterPage');
const BabyKidsForgotPasswordPage = themePart(load_baby_kids, 'BabyKidsForgotPasswordPage');

// Perfume & Fragrances components
const load_perfume_fragrances = () => import('@/components/store/perfume-fragrances');
const PerfumeHeroSection = themePart(load_perfume_fragrances, 'PerfumeHeroSection');
const PerfumeCategorySection = themePart(load_perfume_fragrances, 'PerfumeCategorySection');
const PerfumeNewsletterSection = themePart(load_perfume_fragrances, 'PerfumeNewsletterSection');
const PerfumeFeaturedProductsSection = themePart(load_perfume_fragrances, 'PerfumeFeaturedProductsSection');
const PerfumeTrendingProductsSection = themePart(load_perfume_fragrances, 'PerfumeTrendingProductsSection');
const PerfumeCTASection = themePart(load_perfume_fragrances, 'PerfumeCTASection');
const PerfumeBrandLogoSlider = themePart(load_perfume_fragrances, 'PerfumeBrandLogoSlider');
const PerfumeBlogSection = themePart(load_perfume_fragrances, 'PerfumeBlogSection');
const PerfumeFooter = themePart(load_perfume_fragrances, 'PerfumeFooter');

export interface ThemeComponents {
  HeroSection: React.ComponentType<any>;
  CategorySection: React.ComponentType<any>;
  FeaturedProductsSection: React.ComponentType<any>;
  NewsletterSection: React.ComponentType<any>;
  TrendingProductsSection: React.ComponentType<any>;
  BrandLogoSlider: React.ComponentType<any>;
  InfoBoxesSection?: React.ComponentType<any>;
  CTASection?: React.ComponentType<any>;
  BlogSection: React.ComponentType<any>;
  Footer: React.ComponentType<any>;
  ProductDetailPage: React.ComponentType<any>;
  ProductListingPage?: React.ComponentType<any>;
  LoginPage?: React.ComponentType<any>;
  RegisterPage?: React.ComponentType<any>;
  ForgotPasswordPage?: React.ComponentType<any>;
  WishlistPage?: React.ComponentType<any>;
  CartPage?: React.ComponentType<any>;
  CustomPage?: React.ComponentType<any>;
  ProfilePage?: React.ComponentType<any>;
  OrdersPage?: React.ComponentType<any>;
  BlogPostPage?: React.ComponentType<any>;
  BlogPage?: React.ComponentType<any>;
  CheckoutPage?: React.ComponentType<any>;
  OrderConfirmationPage?: React.ComponentType<any>;
  OrderDetailPage?: React.ComponentType<any>;
}

export const themeRegistry: Record<string, ThemeComponents> = {
  'default': {
    HeroSection,
    CategorySection,
    FeaturedProductsSection,
    NewsletterSection,
    TrendingProductsSection,
    BrandLogoSlider,
    InfoBoxesSection,
    BlogSection,
    Footer,
    ProductDetailPage,
    ProductListingPage
  },
  'home-accessories': {
    HeroSection,
    CategorySection,
    FeaturedProductsSection,
    NewsletterSection,
    TrendingProductsSection,
    BrandLogoSlider,
    CTASection: HomeAccessoriesCTASection,
    BlogSection,
    Footer,
    ProductDetailPage,
    ProductListingPage
  },
  'fashion': {
    HeroSection: FashionHeroSection,
    CategorySection: FashionCategorySection,
    FeaturedProductsSection: FashionFeaturedProductsSection,
    NewsletterSection: FashionNewsletterSection,
    TrendingProductsSection: FashionTrendingProductsSection,
    BrandLogoSlider: FashionBrandLogoSlider,
    CTASection: FashionCTASection,
    BlogSection: FashionBlogSection,
    Footer: FashionFooter,
    ProductDetailPage
  },
  'electronics': {
    HeroSection: ElectronicsHeroSection,
    CategorySection: ElectronicsCategorySection,
    FeaturedProductsSection: ElectronicsFeaturedProductsSection,
    NewsletterSection: ElectronicsNewsletterSection,
    TrendingProductsSection: ElectronicsTrendingProductsSection,
    BrandLogoSlider: ElectronicsBrandLogoSlider,
    InfoBoxesSection: InfoBoxesSection,
    CTASection: ElectronicsCTASection,
    BlogSection: ElectronicsBlogSection,
    Footer: ElectronicsFooter,
    ProductDetailPage
  },
  'beauty-cosmetics': {
    HeroSection: BeautyHeroSection,
    CategorySection: BeautyCategorySection,
    FeaturedProductsSection: BeautyFeaturedProductsSection,
    NewsletterSection: BeautyNewsletterSection,
    TrendingProductsSection: BeautyTrendingProductsSection,
    BrandLogoSlider: BeautyBrandLogoSlider,
    CTASection: BeautyCTASection,
    BlogSection: BeautyBlogSection,
    Footer: BeautyFooter,
    ProductDetailPage
  },
  'jewelry': {
    HeroSection: JewelryHeroSection,
    CategorySection: JewelryCategorySection,
    FeaturedProductsSection: JewelryFeaturedProductsSection,
    NewsletterSection: JewelryNewsletterSection,
    TrendingProductsSection: JewelryTrendingProductsSection,
    BrandLogoSlider: JewelryBrandLogoSlider,
    CTASection: JewelryCTASection,
    BlogSection: JewelryBlogSection,
    Footer: JewelryFooter,
    ProductDetailPage
  },
  'watches': {
    HeroSection: WatchesHeroSection,
    CategorySection: WatchesCategorySection,
    FeaturedProductsSection: WatchesFeaturedProductsSection,
    NewsletterSection: WatchesNewsletterSection,
    TrendingProductsSection: WatchesTrendingProductsSection,
    BrandLogoSlider: WatchesBrandLogoSlider,
    CTASection: WatchesCTASection,
    BlogSection: WatchesBlogSection,
    Footer: WatchesFooter,
    ProductDetailPage
  },
  'furniture-interior': {
    HeroSection: FurnitureHeroSection,
    CategorySection: FurnitureCategorySection,
    FeaturedProductsSection: FurnitureFeaturedProductsSection,
    NewsletterSection: FurnitureNewsletterSection,
    TrendingProductsSection: FurnitureTrendingProductsSection,
    BrandLogoSlider: FurnitureBrandLogoSlider,
    CTASection: FurnitureCTASection,
    BlogSection: FurnitureBlogSection,
    Footer: FurnitureFooter,
    ProductDetailPage
  },
  'cars-automotive': {
    HeroSection: CarsHeroSection,
    CategorySection: CarsCategorySection,
    FeaturedProductsSection: CarsFeaturedProductsSection,
    NewsletterSection: CarsNewsletterSection,
    TrendingProductsSection: CarsTrendingProductsSection,
    BrandLogoSlider: CarsBrandLogoSlider,
    CTASection: CarsCTASection,
    BlogSection: CarsBlogSection,
    Footer: CarsFooter,
    ProductDetailPage
  },
  'baby-kids': {
    HeroSection: BabyKidsHeroSection,
    CategorySection: BabyKidsCategorySection,
    FeaturedProductsSection: BabyKidsFeaturedProductsSection,
    NewsletterSection: BabyKidsNewsletterSection,
    TrendingProductsSection: BabyKidsTrendingProductsSection,
    BrandLogoSlider: BabyKidsBrandLogoSlider,
    CTASection: BabyKidsCTASection,
    BlogSection: BabyKidsBlogSection,
    Footer: BabyKidsFooter,
    ProductDetailPage,
    LoginPage: BabyKidsLoginPage,
    RegisterPage: BabyKidsRegisterPage,
    ForgotPasswordPage: BabyKidsForgotPasswordPage
  },
  'perfume-fragrances': {
    HeroSection: PerfumeHeroSection,
    CategorySection: PerfumeCategorySection,
    FeaturedProductsSection: PerfumeFeaturedProductsSection,
    NewsletterSection: PerfumeNewsletterSection,
    TrendingProductsSection: PerfumeTrendingProductsSection,
    BrandLogoSlider: PerfumeBrandLogoSlider,
    CTASection: PerfumeCTASection,
    BlogSection: PerfumeBlogSection,
    Footer: PerfumeFooter,
    ProductDetailPage,
    ProductListingPage
  }
};

export const getThemeComponents = (theme: string): ThemeComponents => {
  return themeRegistry[theme] || themeRegistry['default'];
};