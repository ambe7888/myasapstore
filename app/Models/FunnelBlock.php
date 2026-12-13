<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FunnelBlock extends Model
{
    protected $fillable = [
        'funnel_id',
        'type',
        'sort_order',
        'is_visible',
        'settings',
    ];

    protected $casts = [
        'settings'   => 'array',
        'is_visible' => 'boolean',
        'sort_order' => 'integer',
    ];

    // ─── Relationships ────────────────────────────────────────────────────

    public function funnel(): BelongsTo
    {
        return $this->belongsTo(ProductFunnel::class, 'funnel_id');
    }

    // ─── Block Type Definitions ───────────────────────────────────────────

    public static function getAvailableTypes(): array
    {
        return [
            'announcement'     => ['label' => 'Bandeau promo',        'icon' => 'megaphone',            'category' => 'header'],
            'hero'             => ['label' => 'Bannière Hero',        'icon' => 'layout',               'category' => 'header'],
            'product_showcase' => ['label' => 'Fiche produit',        'icon' => 'shopping-bag',         'category' => 'product'],
            'price_table'      => ['label' => 'Tableau d\'offre',     'icon' => 'tag',                  'category' => 'product'],
            'order_form'       => ['label' => 'Formulaire COD',       'icon' => 'clipboard-check',      'category' => 'conversion'],
            'cta_button'       => ['label' => 'Bouton d\'action',     'icon' => 'mouse-pointer',        'category' => 'conversion'],
            'whatsapp_cta'     => ['label' => 'Commande WhatsApp',    'icon' => 'message-circle',       'category' => 'conversion'],
            'feature_split'    => ['label' => 'Image + Texte',        'icon' => 'columns',              'category' => 'content'],
            'benefits'         => ['label' => 'Bénéfices clés',       'icon' => 'check-circle',         'category' => 'content'],
            'comparison'       => ['label' => 'Comparatif',           'icon' => 'git-compare',          'category' => 'content'],
            'delivery_info'    => ['label' => 'Livraison & paiement', 'icon' => 'truck',                'category' => 'content'],
            'faq'              => ['label' => 'Questions (FAQ)',      'icon' => 'help-circle',          'category' => 'content'],
            'text_block'       => ['label' => 'Texte éditorial',      'icon' => 'type',                 'category' => 'content'],
            'stats_bar'        => ['label' => 'Chiffres clés',        'icon' => 'bar-chart',            'category' => 'social'],
            'testimonials'     => ['label' => 'Avis clients',         'icon' => 'message-square',       'category' => 'social'],
            'trust_badges'     => ['label' => 'Badges confiance',     'icon' => 'shield',               'category' => 'social'],
            'guarantee'        => ['label' => 'Garantie',             'icon' => 'award',                'category' => 'social'],
            'countdown'        => ['label' => 'Compte à rebours',     'icon' => 'clock',                'category' => 'urgency'],
            'urgency'          => ['label' => 'Stock & visiteurs',    'icon' => 'flame',                'category' => 'urgency'],
            'image_gallery'    => ['label' => 'Galerie photos',       'icon' => 'grid',                 'category' => 'media'],
            'image_block'      => ['label' => 'Image unique',         'icon' => 'image',                'category' => 'media'],
            'video'            => ['label' => 'Vidéo (VSL)',          'icon' => 'play-circle',          'category' => 'media'],
            'spacer'           => ['label' => 'Espaceur',             'icon' => 'minus',                'category' => 'layout'],
            'divider'          => ['label' => 'Séparateur',           'icon' => 'separator-horizontal', 'category' => 'layout'],
        ];
    }

    /**
     * Get all default settings keyed by block type.
     */
    public static function getAllDefaultSettings(): array
    {
        $all = [];
        foreach (array_keys(self::getAvailableTypes()) as $type) {
            $all[$type] = self::getDefaultSettings($type);
        }
        return $all;
    }

    /**
     * Get default settings for a block type.
     */
    public static function getDefaultSettings(string $type): array
    {
        $defaults = [
            'announcement' => [
                'text'             => 'Livraison rapide · Paiement à la livraison disponible aujourd\'hui',
                'badge'            => 'OFFRE DU JOUR',
                'bg_color'         => '#0f172a',
                'text_color'       => '#ffffff',
                'accent_color'     => '#16a34a',
            ],
            'urgency' => [
                'show_visitors'    => true,
                'visitors_min'     => 14,
                'visitors_max'     => 38,
                'show_stock'       => true,
                'stock_text'       => 'Stock limité — Plus que {stock} exemplaires disponibles',
                'fake_stock'       => 7,
                'stock_percent'    => 22,
                'bg_color'         => '#ffffff',
                'accent_color'     => '#dc2626',
            ],
            'order_form' => [
                'title'            => 'Commandez en 30 secondes',
                'subtitle'         => 'Paiement à la livraison — Aucun paiement en ligne requis',
                'button_text'      => 'CONFIRMER MA COMMANDE',
                'button_color'     => '#16a34a',
                'bg_color'         => '#f8fafc',
                'show_whatsapp'    => true,
                'show_email'       => false,
                'show_delivery_date' => false,
                'pulse_button'     => true,
                'free_shipping_min_qty' => 0,
                'trust_lines'      => ['Paiement à la livraison (0 risque)', 'Expédition express sous 24h', 'Service client disponible 7j/7'],
                'success_message'  => 'Merci ! Votre commande est enregistrée. Un conseiller vous appelle très vite pour confirmer la livraison.',
                'offers'           => [
                    ['label' => '1 article', 'sublabel' => 'Offre découverte', 'qty' => 1, 'total' => 0, 'badge' => '', 'free_shipping' => false],
                    ['label' => '2 articles', 'sublabel' => 'Économisez 15%', 'qty' => 2, 'total' => 0, 'badge' => 'Populaire', 'free_shipping' => false],
                    ['label' => '3 articles', 'sublabel' => 'Économisez 25%', 'qty' => 3, 'total' => 0, 'badge' => 'Meilleure offre', 'free_shipping' => false],
                ],
            ],
            'delivery_info' => [
                'title'            => 'Livraison rapide & paiement sécurisé',
                'subtitle'         => 'Recevez votre colis directement chez vous ou au bureau.',
                'bg_color'         => '#ffffff',
                'rows'             => [
                    ['zone' => 'Capitale & grande ville', 'delay' => 'Sous 24h', 'price' => 'Gratuite'],
                    ['zone' => 'Villes secondaires', 'delay' => '24 à 48h', 'price' => 'Gratuite'],
                    ['zone' => 'Intérieur du pays', 'delay' => '2 à 3 jours', 'price' => 'Sur devis'],
                ],
                'payment_methods'  => 'Espèces à la livraison · Mobile Money · Wave · Orange Money',
            ],
            'hero' => [
                'badge'            => 'BEST-SELLER 2026',
                'headline'         => 'Le produit qui simplifie votre quotidien',
                'subheadline'      => 'Commandez aujourd\'hui et profitez d\'une livraison rapide avec paiement à la réception.',
                'cta_text'         => 'Commander maintenant',
                'secondary_text'   => 'Paiement à la livraison · Garantie 30 jours',
                'cta_color'        => '#16a34a',
                'cta_text_color'   => '#ffffff',
                'bg_color'         => '#0f172a',
                'text_color'       => '#ffffff',
                'show_image'       => true,
                'show_rating'      => true,
                'rating_text'      => '4.9/5 · +500 clients satisfaits',
                'show_price'       => true,
                'custom_image'     => '',
                'image_position'   => 'right', // right, left, center
                'padding'          => 'large',
            ],
            'product_showcase' => [
                'eyebrow'          => 'OFFRE EXCLUSIVE',
                'show_price'       => true,
                'show_variants'    => true,
                'show_rating'      => true,
                'show_stock'       => true,
                'show_gallery'     => true,
                'show_description' => true,
                'highlights'       => [
                    'Qualité supérieure testée et approuvée',
                    'Expédition rapide et colis suivi',
                    'Paiement à la livraison sans avance',
                ],
                'cta_text'         => 'Je commande maintenant',
                'cta_color'        => '#16a34a',
                'bg_color'         => '#ffffff',
                'layout'           => 'image-left',
            ],
            'feature_split' => [
                'badge'            => 'POURQUOI ÇA MARCHE',
                'title'            => 'Conçu pour des résultats visibles dès le premier jour',
                'description'      => 'Expliquez ici comment votre produit résout concrètement le problème de vos clients avec simplicité et efficacité.',
                'bullets'          => [
                    'Prise en main immédiate, sans effort',
                    'Matériaux durables et finition soignée',
                    'Approuvé par des centaines d\'acheteurs',
                ],
                'cta_text'         => 'Profiter de l\'offre',
                'cta_color'        => '#0f172a',
                'show_cta'         => true,
                'image'            => '',
                'layout'           => 'image-left', // image-left, image-right
                'bg_color'         => '#ffffff',
            ],
            'comparison' => [
                'title'            => 'Pourquoi nous choisir ?',
                'subtitle'         => 'La différence se voit sur chaque détail.',
                'our_label'        => 'Notre produit',
                'other_label'      => 'Autres vendeurs',
                'accent_color'     => '#16a34a',
                'bg_color'         => '#f8fafc',
                'rows'             => [
                    ['feature' => 'Qualité originale vérifiée', 'us' => true, 'others' => false],
                    ['feature' => 'Paiement à la livraison', 'us' => true, 'others' => false],
                    ['feature' => 'Livraison express 24h - 48h', 'us' => true, 'others' => false],
                    ['feature' => 'Garantie satisfait ou remboursé', 'us' => true, 'others' => false],
                    ['feature' => 'Support client réactif 7j/7', 'us' => true, 'others' => false],
                ],
            ],
            'stats_bar' => [
                'bg_color'         => '#0f172a',
                'text_color'       => '#ffffff',
                'accent_color'     => '#34d399',
                'items'            => [
                    ['value' => '10 000+', 'label' => 'Clients livrés'],
                    ['value' => '4.9/5', 'label' => 'Note moyenne'],
                    ['value' => '24h', 'label' => 'Expédition rapide'],
                    ['value' => '98%', 'label' => 'Recommandent'],
                ],
            ],
            'image_gallery' => [
                'title'            => 'En images',
                'subtitle'         => 'Découvrez le produit sous tous ses angles.',
                'columns'          => 3,
                'use_product_images' => true,
                'images'           => [],
                'bg_color'         => '#ffffff',
            ],
            'whatsapp_cta' => [
                'title'            => 'Besoin d\'aide ou envie de commander sur WhatsApp ?',
                'subtitle'         => 'Notre équipe vous répond en quelques minutes et valide votre livraison.',
                'button_text'      => 'Commander sur WhatsApp',
                'phone'            => '',
                'prefill_message'  => 'Bonjour, je souhaite commander : {product}',
                'bg_color'         => '#f0fdf4',
                'accent_color'     => '#16a34a',
            ],
            'benefits' => [
                'title'            => 'Pourquoi nos clients l\'adorent',
                'subtitle'         => 'Tout ce qui fait la différence au quotidien.',
                'layout'           => 'cards', // cards, list
                'accent_color'     => '#16a34a',
                'bg_color'         => '#f8fafc',
                'items'            => [
                    ['icon' => 'sparkles', 'title' => 'Qualité premium', 'description' => 'Sélectionné et contrôlé avant chaque expédition.'],
                    ['icon' => 'truck', 'title' => 'Livraison express', 'description' => 'Livré rapidement chez vous avec suivi par téléphone.'],
                    ['icon' => 'shield', 'title' => 'Paiement sécurisé', 'description' => 'Réglez sereinement à la réception de votre colis.'],
                ],
            ],
            'testimonials' => [
                'title'            => 'Avis clients vérifiés',
                'subtitle'         => 'Des centaines de commandes déjà livrées avec succès.',
                'bg_color'         => '#ffffff',
                'layout'           => 'grid', // grid, list
                'use_product_reviews' => false,
                'items'            => [
                    ['name' => 'Amina K.', 'city' => 'Abidjan', 'rating' => 5, 'verified' => true, 'text' => 'Reçu en moins de 24h ! Exactement conforme aux photos, la qualité est vraiment au rendez-vous.', 'avatar' => ''],
                    ['name' => 'Moussa D.', 'city' => 'Dakar', 'rating' => 5, 'verified' => true, 'text' => 'Paiement à la livraison très pratique, le livreur m\'a appelé avant de passer. Je recommande à 100%.', 'avatar' => ''],
                    ['name' => 'Fatou S.', 'city' => 'Douala', 'rating' => 5, 'verified' => true, 'text' => 'J\'ai pris le pack de 2 pour offrir le deuxième, super rapport qualité-prix.', 'avatar' => ''],
                ],
            ],
            'countdown' => [
                'title'            => 'Offre promotionnelle — se termine dans :',
                'end_date'         => '',
                'end_time'         => '23:59:59',
                'duration_hours'   => 6,
                'mode'             => 'duration', // 'duration' or 'fixed_date'
                'style'            => 'cards', // cards, banner, minimal
                'bg_color'         => '#0f172a',
                'text_color'       => '#ffffff',
                'accent_color'     => '#ef4444',
                'show_labels'      => true,
            ],
            'video' => [
                'url'              => '',
                'autoplay'         => false,
                'title'            => 'Découvrez le produit en action',
                'subtitle'         => 'Regardez cette courte démonstration de 60 secondes.',
                'bg_color'         => '#0f172a',
                'text_color'       => '#ffffff',
                'aspect_ratio'     => '16:9',
            ],
            'text_block' => [
                'content'          => '<h2>Votre titre accrocheur</h2><p>Racontez l\'histoire de votre produit, ses avantages concrets et pourquoi vos clients le choisissent.</p>',
                'bg_color'         => '#ffffff',
                'text_color'       => '#0f172a',
                'text_align'       => 'left',
                'padding'          => 'medium',
            ],
            'image_block' => [
                'image'            => '',
                'alt'              => '',
                'caption'          => '',
                'width'            => 'contained', // full, contained
                'rounded'          => true,
                'bg_color'         => '#ffffff',
                'link'             => '',
            ],
            'faq' => [
                'title'            => 'Questions fréquentes',
                'subtitle'         => 'Toutes les réponses avant de passer commande.',
                'bg_color'         => '#f8fafc',
                'items'            => [
                    ['question' => 'Comment se passe le paiement ?', 'answer' => 'Vous payez directement à la livraison (espèces ou Mobile Money) après avoir reçu votre colis.'],
                    ['question' => 'Quel est le délai de livraison ?', 'answer' => 'La livraison prend entre 24h et 48h selon votre ville. Notre livreur vous contacte avant son passage.'],
                    ['question' => 'Et si le produit ne me convient pas ?', 'answer' => 'Vous bénéficiez de notre garantie satisfaction. Contactez notre support et nous trouvons immédiatement une solution.'],
                ],
            ],
            'trust_badges' => [
                'bg_color'         => '#ffffff',
                'accent_color'     => '#0f172a',
                'items'            => [
                    ['icon' => 'lock', 'label' => 'Paiement à la livraison'],
                    ['icon' => 'truck', 'label' => 'Livraison 24h - 48h'],
                    ['icon' => 'refresh-cw', 'label' => 'Échange facile'],
                    ['icon' => 'award', 'label' => 'Qualité garantie'],
                ],
            ],
            'guarantee' => [
                'title'            => 'Garantie 100% Satisfait ou Remboursé',
                'description'      => 'Commandez en toute sérénité : si le produit ne correspond pas à vos attentes, notre équipe vous échange ou vous rembourse sous 30 jours.',
                'badge_text'       => '30 Jours',
                'bg_color'         => '#f0fdf4',
                'text_color'       => '#14532d',
                'border_color'     => '#16a34a',
            ],
            'price_table' => [
                'original_price'   => '',
                'sale_price'       => '',
                'currency_symbol'  => 'FCFA',
                'label'            => 'OFFRE SPÉCIALE LIMITÉE',
                'title'            => 'Pack Complet Prêt à l\'Emploi',
                'savings_text'     => 'Économisez {amount}',
                'features'         => [
                    'Produit original garanti',
                    'Livraison rapide directement chez vous',
                    'Paiement sécurisé à la réception',
                    'Support client dédié 7j/7',
                ],
                'cta_text'         => 'Profiter de cette offre',
                'cta_color'        => '#16a34a',
                'bg_color'         => '#ffffff',
            ],
            'cta_button' => [
                'text'             => 'Commander maintenant',
                'color'            => '#16a34a',
                'text_color'       => '#ffffff',
                'size'             => 'large',
                'width'            => 'full',
                'bg_color'         => '#ffffff',
                'padding'          => 'medium',
                'pulse'            => false,
                'subtext'          => 'Livraison rapide · Paiement à la livraison',
            ],
            'spacer' => [
                'height'           => 48,
                'bg_color'         => '#ffffff',
            ],
            'divider' => [
                'style'            => 'solid', // solid, dashed, dotted
                'color'            => '#e2e8f0',
                'thickness'        => 1,
                'bg_color'         => '#ffffff',
                'margin'           => 'medium',
            ],
        ];

        return $defaults[$type] ?? [];
    }

    // ─── Conversion Templates (YouCan / Shopify / Systeme.io) ─────────────

    public static function getTemplates(): array
    {
        return [
            [
                'key'         => 'youcan_cod',
                'name'        => 'YouCan Express (COD)',
                'tag'         => 'Recommandé COD',
                'style'       => 'youcan',
                'description' => 'Conçu pour convertir sur mobile : fiche produit + galerie, packs dégressifs 1/2/3 et formulaire rapide.',
                'accent'      => '#16a34a',
                'blocks_preview' => ['Bandeau promo', 'Fiche produit', 'Stock & visiteurs', 'Formulaire COD', 'Image + Texte', 'Comparatif', 'Avis clients', 'Livraison', 'FAQ'],
            ],
            [
                'key'         => 'shopify_brand',
                'name'        => 'Shopify Marque Premium',
                'tag'         => 'E-commerce DTC',
                'style'       => 'shopify',
                'description' => 'Mise en page large façon boutique Shopify 2.0 : Hero split, chiffres clés, sections Image + Texte et galerie.',
                'accent'      => '#0f172a',
                'blocks_preview' => ['Bandeau promo', 'Hero Split', 'Chiffres clés', 'Image + Texte', 'Galerie', 'Bénéfices', 'Formulaire COD', 'Avis clients', 'Garantie', 'FAQ'],
            ],
            [
                'key'         => 'systeme_io',
                'name'        => 'Systeme.io Page de Vente',
                'tag'         => 'Haute Persuasion',
                'style'       => 'systeme',
                'description' => 'Structure marketing complète : accroche forte, vidéo VSL, compte à rebours, tableau d\'offre et garantie blindée.',
                'accent'      => '#4f46e5',
                'blocks_preview' => ['Bandeau promo', 'Hero Centré', 'Vidéo VSL', 'Compte à rebours', 'Bénéfices', 'Comparatif', 'Avis clients', 'Tableau d\'offre', 'Formulaire COD', 'Garantie', 'FAQ'],
            ],
            [
                'key'         => 'blank',
                'name'        => 'Page vierge',
                'tag'         => 'Libre',
                'style'       => 'blank',
                'description' => 'Démarrez avec une toile blanche et composez votre tunnel bloc par bloc selon vos besoins.',
                'accent'      => '#6366f1',
                'blocks_preview' => ['Composition libre'],
            ],
        ];
    }

    /**
     * Build pre-populated page settings + starter blocks for a given template and product.
     */
    public static function buildTemplateData(string $templateKey, ?Product $product = null, string $currencySymbol = 'FCFA', ?string $storePhone = null): array
    {
        $productName = $product?->name ?: 'Votre produit vedette';
        $regularPrice = (float) ($product?->price ?? 0);
        $salePrice = ($product && $product->sale_price && (float) $product->sale_price > 0)
            ? (float) $product->sale_price
            : $regularPrice;
        $hasPromo = $regularPrice > 0 && $salePrice > 0 && $salePrice < $regularPrice;

        $roundOffer = static function (float $val): int {
            if ($val <= 0) return 0;
            if ($val >= 1000) return (int) (round($val / 100) * 100);
            return (int) round($val);
        };

        $pack2Total = $salePrice > 0 ? $roundOffer($salePrice * 2 * 0.85) : 0;
        $pack3Total = $salePrice > 0 ? $roundOffer($salePrice * 3 * 0.75) : 0;

        $offers = [
            ['label' => '1 × ' . \Illuminate\Support\Str::limit($productName, 26), 'sublabel' => 'Offre découverte', 'qty' => 1, 'total' => $salePrice > 0 ? $roundOffer($salePrice) : 0, 'badge' => ''],
            ['label' => '2 × ' . \Illuminate\Support\Str::limit($productName, 26), 'sublabel' => 'Économisez 15%', 'qty' => 2, 'total' => $pack2Total, 'badge' => 'Populaire'],
            ['label' => '3 × ' . \Illuminate\Support\Str::limit($productName, 26), 'sublabel' => 'Économisez 25%', 'qty' => 3, 'total' => $pack3Total, 'badge' => 'Meilleure offre'],
        ];

        $merge = static function (string $type, array $overrides = []): array {
            return [
                'type'     => $type,
                'settings' => array_replace(self::getDefaultSettings($type), $overrides),
            ];
        };

        if ($templateKey === 'blank') {
            return [
                'settings' => [
                    'template'           => 'blank',
                    'bg_color'           => '#ffffff',
                    'accent_color'       => '#4f46e5',
                    'font_family'        => 'Inter',
                    'max_width'          => '860px',
                    'button_radius'      => 'xl',
                    'show_header'        => false,
                    'sticky_bar'         => true,
                    'social_proof_popup' => false,
                    'whatsapp_float'     => false,
                    'whatsapp_phone'     => $storePhone ?? '',
                ],
                'blocks' => [],
            ];
        }

        if ($templateKey === 'shopify_brand') {
            return [
                'settings' => [
                    'template'           => 'shopify_brand',
                    'bg_color'           => '#ffffff',
                    'accent_color'       => '#0f172a',
                    'font_family'        => 'Plus Jakarta Sans',
                    'max_width'          => '1040px',
                    'button_radius'      => 'lg',
                    'show_header'        => true,
                    'sticky_bar'         => true,
                    'social_proof_popup' => true,
                    'whatsapp_float'     => !empty($storePhone),
                    'whatsapp_phone'     => $storePhone ?? '',
                ],
                'blocks' => [
                    $merge('announcement', [
                        'badge'      => 'LIVRAISON OFFERTE',
                        'text'       => 'Livraison express disponible aujourd\'hui · Paiement à la réception',
                        'bg_color'   => '#0f172a',
                        'text_color' => '#ffffff',
                    ]),
                    $merge('hero', [
                        'badge'          => $hasPromo ? 'OFFRE SPÉCIALE' : 'NOUVELLE COLLECTION',
                        'headline'       => $productName,
                        'subheadline'    => \Illuminate\Support\Str::limit(strip_tags((string) ($product?->description ?? '')), 150) ?: 'Qualité exceptionnelle pensée pour durer. Commandez maintenant et payez à la livraison.',
                        'cta_text'       => 'Commander maintenant',
                        'cta_color'      => '#16a34a',
                        'bg_color'       => '#0f172a',
                        'text_color'     => '#ffffff',
                        'image_position' => 'right',
                    ]),
                    $merge('stats_bar', [
                        'bg_color'     => '#f8fafc',
                        'text_color'   => '#0f172a',
                        'accent_color' => '#16a34a',
                    ]),
                    $merge('feature_split', [
                        'badge'       => 'QUALITÉ SUPÉRIEURE',
                        'title'       => 'Pensé pour vous simplifier la vie',
                        'description' => 'Chaque détail de ' . $productName . ' a été conçu pour offrir une expérience fluide, durable et immédiate.',
                        'layout'      => 'image-left',
                        'cta_color'   => '#0f172a',
                    ]),
                    $merge('image_gallery', [
                        'title'   => 'Galerie produit',
                        'columns' => 3,
                    ]),
                    $merge('benefits', [
                        'title'        => 'Les avantages inclus',
                        'layout'       => 'cards',
                        'accent_color' => '#0f172a',
                    ]),
                    $merge('order_form', [
                        'title'        => 'Choisissez votre pack',
                        'subtitle'     => 'Livraison rapide · Paiement à la réception',
                        'button_text'  => 'FINALISER MA COMMANDE',
                        'button_color' => '#0f172a',
                        'offers'       => $offers,
                    ]),
                    $merge('testimonials', [
                        'title'               => 'Ce que disent nos clients',
                        'layout'              => 'grid',
                        'use_product_reviews' => true,
                    ]),
                    $merge('guarantee'),
                    $merge('faq'),
                ],
            ];
        }

        if ($templateKey === 'systeme_io') {
            return [
                'settings' => [
                    'template'           => 'systeme_io',
                    'bg_color'           => '#ffffff',
                    'accent_color'       => '#4f46e5',
                    'font_family'        => 'Outfit',
                    'max_width'          => '880px',
                    'button_radius'      => 'xl',
                    'show_header'        => false,
                    'sticky_bar'         => true,
                    'social_proof_popup' => true,
                    'whatsapp_float'     => !empty($storePhone),
                    'whatsapp_phone'     => $storePhone ?? '',
                ],
                'blocks' => [
                    $merge('announcement', [
                        'badge'      => 'OFFRE LIMITÉE',
                        'text'       => 'Profitez du tarif promotionnel avant la fin du compteur !',
                        'bg_color'   => '#4f46e5',
                        'text_color' => '#ffffff',
                    ]),
                    $merge('hero', [
                        'badge'          => 'DÉCOUVREZ LA SOLUTION',
                        'headline'       => $productName . ' — Des résultats immédiats sans compromis',
                        'subheadline'    => 'Rejoignez des centaines de clients satisfaits et recevez votre commande directement chez vous.',
                        'cta_text'       => 'OUI, JE VEUX EN PROFITER',
                        'cta_color'      => '#4f46e5',
                        'bg_color'       => '#0f172a',
                        'text_color'     => '#ffffff',
                        'image_position' => 'center',
                    ]),
                    $merge('video', [
                        'title'    => 'Voyez par vous-même en 60 secondes',
                        'bg_color' => '#ffffff',
                        'text_color' => '#0f172a',
                    ]),
                    $merge('countdown', [
                        'title'        => 'Cette offre spéciale expire dans :',
                        'bg_color'     => '#4f46e5',
                        'accent_color' => '#f59e0b',
                        'style'        => 'cards',
                    ]),
                    $merge('benefits', [
                        'title'        => 'Ce que vous allez adorer',
                        'layout'       => 'cards',
                        'accent_color' => '#4f46e5',
                    ]),
                    $merge('comparison', [
                        'our_label'    => $productName,
                        'accent_color' => '#4f46e5',
                    ]),
                    $merge('testimonials', [
                        'title'               => 'Ils ont testé et approuvé',
                        'layout'              => 'grid',
                        'use_product_reviews' => true,
                    ]),
                    $merge('price_table', [
                        'label'           => 'OFFRE EXCLUSIVE DU JOUR',
                        'title'           => $productName,
                        'original_price'  => $hasPromo ? (string) $roundOffer($regularPrice) : ($salePrice > 0 ? (string) $roundOffer($salePrice * 1.35) : ''),
                        'sale_price'      => $salePrice > 0 ? (string) $roundOffer($salePrice) : '',
                        'currency_symbol' => $currencySymbol,
                        'cta_text'        => 'Commander au tarif promo',
                        'cta_color'       => '#4f46e5',
                    ]),
                    $merge('order_form', [
                        'title'        => 'Validez votre commande maintenant',
                        'button_text'  => 'JE VALIDE MA COMMANDE',
                        'button_color' => '#4f46e5',
                        'offers'       => $offers,
                    ]),
                    $merge('guarantee'),
                    $merge('faq'),
                    $merge('cta_button', [
                        'text'  => 'Oui, je profite de l\'offre maintenant',
                        'color' => '#4f46e5',
                        'pulse' => true,
                    ]),
                ],
            ];
        }

        // Default: youcan_cod (YouCan Express COD — high-converting mobile-first)
        return [
            'settings' => [
                'template'           => 'youcan_cod',
                'bg_color'           => '#ffffff',
                'accent_color'       => '#16a34a',
                'font_family'        => 'Inter',
                'max_width'          => '860px',
                'button_radius'      => 'xl',
                'show_header'        => true,
                'sticky_bar'         => true,
                'social_proof_popup' => true,
                'whatsapp_float'     => !empty($storePhone),
                'whatsapp_phone'     => $storePhone ?? '',
            ],
            'blocks' => [
                $merge('announcement', [
                    'badge'      => 'PAIEMENT À LA LIVRAISON',
                    'text'       => 'Commandez aujourd\'hui · Livraison express 24h-48h · Zéro risque',
                    'bg_color'   => '#16a34a',
                    'text_color' => '#ffffff',
                ]),
                $merge('product_showcase', [
                    'eyebrow'   => $hasPromo ? 'PROMO LIMITÉE' : 'BEST-SELLER',
                    'cta_text'  => 'Commander maintenant',
                    'cta_color' => '#16a34a',
                ]),
                $merge('urgency', [
                    'bg_color'     => '#ffffff',
                    'accent_color' => '#dc2626',
                ]),
                $merge('order_form', [
                    'title'        => 'Commandez maintenant',
                    'subtitle'     => 'Remplissez vos coordonnées — Paiement à la livraison',
                    'button_text'  => 'CONFIRMER MA COMMANDE',
                    'button_color' => '#16a34a',
                    'offers'       => $offers,
                ]),
                $merge('trust_badges', [
                    'accent_color' => '#16a34a',
                ]),
                $merge('feature_split', [
                    'badge'       => 'QUALITÉ GARANTIE',
                    'title'       => 'Pourquoi choisir ' . $productName . ' ?',
                    'description' => \Illuminate\Support\Str::limit(strip_tags((string) ($product?->description ?? '')), 180) ?: 'Un produit sélectionné avec soin pour répondre immédiatement à vos attentes.',
                    'layout'      => 'image-left',
                    'cta_color'   => '#16a34a',
                ]),
                $merge('comparison', [
                    'our_label'    => $productName,
                    'accent_color' => '#16a34a',
                ]),
                $merge('testimonials', [
                    'title'               => 'Avis de nos clients vérifiés',
                    'layout'              => 'grid',
                    'use_product_reviews' => true,
                ]),
                $merge('delivery_info'),
                $merge('faq'),
            ],
        ];
    }

    /**
     * Get templates with pre-built starter blocks for the builder's 1-click template gallery.
     */
    public static function getTemplatesWithBlocks(?Product $product = null, string $currencySymbol = 'FCFA', ?string $storePhone = null): array
    {
        return array_map(function (array $tpl) use ($product, $currencySymbol, $storePhone) {
            $built = self::buildTemplateData($tpl['key'], $product, $currencySymbol, $storePhone);
            return array_merge($tpl, [
                'settings' => $built['settings'],
                'blocks'   => $built['blocks'],
            ]);
        }, self::getTemplates());
    }
}
