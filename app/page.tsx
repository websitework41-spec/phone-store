'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { SMARTPHONES, BRANDS, formatPKR, getPhonePrice } from '@/data/smartphones';
import { getActiveCatalog } from '@/lib/catalog';
import { matchesSearchQuery } from '@/lib/search';
import { Smartphone, FilterState, CartItem, SmartphoneVariant, SmartphoneColor } from '@/types';
import { Navbar } from '@/components/Navbar';
import { CategoryNavSlider, STORE_CATEGORIES } from '@/components/CategoryNavSlider';
import { HeroBanner } from '@/components/HeroBanner';
import { FilterSidebar } from '@/components/FilterSidebar';
import { PhoneCard } from '@/components/PhoneCard';
import dynamic from 'next/dynamic';

// Performance Optimization: Defer loading interactive checkout/compare drawers to reduce initial main-thread JS
const ComparisonDock = dynamic(
  () => import('@/components/ComparisonDock').then((m) => m.ComparisonDock),
  { ssr: false }
);
const CartDrawer = dynamic(
  () => import('@/components/CartDrawer').then((m) => m.CartDrawer),
  { ssr: false }
);
const QuickPurchaseModal = dynamic(
  () => import('@/components/QuickPurchaseModal').then((m) => m.QuickPurchaseModal),
  { ssr: false }
);

import { Footer } from '@/components/Footer';
import { FlashSaleCountdown } from '@/components/FlashSaleCountdown';
import { sanitizeText } from '@/lib/security';
import {
  CatalogBannerS24Ultra,
  CatalogBannerDualCards,
  CatalogBannerBankEMI,
  CatalogBannerOpenParcel,
} from '@/components/PromotionalBanners';
import {
  ShieldCheck,
  PackageCheck,
  Award,
  Filter,
  CheckCircle,
  Truck,
  PhoneCall,
  Mail,
  X,
  CreditCard,
  Banknote,
  Building,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  ArrowRight,
  ExternalLink,
  Flame,
  Zap,
  Sparkles,
  Smartphone as PhoneIcon,
  Clock,
  MessageSquare,
  SlidersHorizontal,
} from 'lucide-react';

function HomeContent() {
  const searchParams = useSearchParams();

  // Master Filters State
  const [filters, setFilters] = useState<FilterState>({
    searchQuery: '',
    selectedCategory: undefined,
    selectedBrands: [],
    priceRange: [0, 700000],
    selectedRam: [],
    selectedStorage: [],
    ptaApprovedOnly: false,
    inStockOnly: false,
    sortBy: 'popularity',
    specFilter: undefined,
  });

  // Global compare & cart states
  const [comparingPhones, setComparingPhones] = useState<Smartphone[]>([]);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [activePolicyModal, setActivePolicyModal] = useState<string | null>(null);

  // Quick Purchase Form Modal state
  const [quickBuyPhone, setQuickBuyPhone] = useState<Smartphone | null>(null);
  const [quickBuyVariant, setQuickBuyVariant] = useState<SmartphoneVariant | null>(null);
  const [quickBuyColor, setQuickBuyColor] = useState<SmartphoneColor | null>(null);
  const [isQuickBuyOpen, setIsQuickBuyOpen] = useState(false);

  // Pagination state
  const [visibleCount, setVisibleCount] = useState<number>(24);
  const [catalog, setCatalog] = useState<Smartphone[]>(() => getActiveCatalog(SMARTPHONES));

  // Sync catalog with dynamic database / disk updates & local deletions from admin
  useEffect(() => {
    const syncCatalog = () => {
      setCatalog(getActiveCatalog());
    };

    const fetchCatalog = () => {
      fetch('/api/admin/products?_t=' + Date.now(), { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          if (data.success && Array.isArray(data.products)) {
            const deletedSet = new Set(
              Array.isArray(data.deletedIds)
                ? data.deletedIds.map((id: string) => id.toLowerCase().trim())
                : []
            );
            const authoritative = deletedSet.size > 0
              ? data.products.filter(
                  (p: Smartphone) =>
                    !deletedSet.has(p.id?.toLowerCase().trim()) &&
                    !deletedSet.has(p.slug?.toLowerCase().trim())
                )
              : data.products;
            setCatalog(getActiveCatalog(authoritative));
          } else {
            syncCatalog();
          }
        })
        .catch(() => {
          syncCatalog();
        });
    };

    // Initial sync and fetch
    syncCatalog();
    fetchCatalog();

    window.addEventListener('hamzastore_products_updated', syncCatalog);
    window.addEventListener('voltphone_products_updated', syncCatalog);
    window.addEventListener('storage', syncCatalog);

    return () => {
      window.removeEventListener('hamzastore_products_updated', syncCatalog);
      window.removeEventListener('voltphone_products_updated', syncCatalog);
      window.removeEventListener('storage', syncCatalog);
    };
  }, []);

  const isInitialMount = useRef(true);

  // Synchronize cart with localStorage on mount & listen to other tabs
  useEffect(() => {
    try {
      const saved = localStorage.getItem('voltphone_cart');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCartItems(parsed);
        }
      }
    } catch {
      // ignore
    }

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'voltphone_cart' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setCartItems(parsed);
          }
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  // Persist cart to localStorage on updates (survives reloads and page changes)
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    try {
      localStorage.setItem('voltphone_cart', JSON.stringify(cartItems));
    } catch {
      // ignore
    }
  }, [cartItems]);

  // Read URL query params securely on client load & route changes
  useEffect(() => {
    if (!searchParams) return;
    const brandParam = sanitizeText(searchParams.get('brand') || '', 40);
    const searchParam = sanitizeText(
      searchParams.get('search') || searchParams.get('q') || searchParams.get('query') || '',
      100
    );
    const maxPriceParam = searchParams.get('maxPrice');
    const minPriceParam = searchParams.get('minPrice');
    const categoryParam = searchParams.get('category');
    const specParam = searchParams.get('spec');

    setFilters((prev) => {
      let updated = { ...prev };
      if (brandParam && BRANDS.includes(brandParam)) {
        updated.selectedBrands = brandParam === 'All Brands' ? [] : [brandParam];
      }
      if (searchParam) {
        updated.searchQuery = searchParam;
        if (!brandParam) {
          updated.selectedBrands = [];
        }
      }
      if (maxPriceParam) {
        const parsedMax = parseInt(maxPriceParam, 10);
        if (!isNaN(parsedMax) && parsedMax > 0) {
          updated.priceRange = [0, parsedMax];
          updated.selectedBrands = [];
        }
      }
      if (minPriceParam) {
        const parsedMin = parseInt(minPriceParam, 10);
        if (!isNaN(parsedMin) && parsedMin > 0) {
          updated.priceRange = [parsedMin, 700000];
          updated.selectedBrands = [];
        }
      }
      if (categoryParam) {
        if (categoryParam === 'keypad') {
          updated.selectedBrands = ['Nokia', 'Itel'];
          updated.priceRange = [0, 700000];
          updated.selectedCategory = 'mobiles';
        } else {
          updated.selectedCategory = categoryParam;
        }
      }
      if (specParam) {
        updated.specFilter = specParam;
      }
      return updated;
    });

    if (searchParam) {
      setTimeout(() => {
        const catalogEl = document.getElementById('catalog');
        if (catalogEl) {
          catalogEl.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
    }
  }, [searchParams]);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleCount(24);
  }, [
    filters.searchQuery,
    filters.selectedCategory,
    filters.selectedBrands,
    filters.priceRange,
    filters.selectedRam,
    filters.selectedStorage,
    filters.ptaApprovedOnly,
    filters.inStockOnly,
    filters.sortBy,
    filters.specFilter,
  ]);

  // Flash deals calculation (top 4 discount items)
  const flashSalePhones = useMemo(() => {
    return [...catalog]
      .filter((p) => p.inStock && p.discountPercent >= 20)
      .sort((a, b) => b.discountPercent - a.discountPercent)
      .slice(0, 4);
  }, [catalog]);

  // Filter & Sort Logic
  const filteredPhones = useMemo(() => {
    return catalog.filter((phone) => {
      // Never show out-of-stock phones on the storefront
      if (!phone.inStock || (phone.stockQty ?? 0) <= 0) {
        return false;
      }

      // Spec Filter
      if (filters.specFilter === '120hz-amoled') {
        const is120Hz =
          phone.specs.refreshRate?.includes('120') ||
          phone.specs.displayType?.includes('120') ||
          phone.specs.screen?.includes('120');
        const isAmoled =
          /amoled|oled/i.test(phone.specs.displayType || '') ||
          /amoled|oled/i.test(phone.specs.screen || '') ||
          /amoled|oled/i.test(phone.keyHighlights?.display || '');
        if (!is120Hz || !isAmoled) return false;
      }

      // Category Filter (Mobiles vs Earbuds vs Watches vs Accessories)
      if (filters.selectedCategory) {
        if (filters.selectedCategory === 'mobiles') {
          if (phone.category && phone.category !== 'mobiles') return false;
        } else {
          if (phone.category !== filters.selectedCategory) return false;
        }
      }

      const phonePrice = getPhonePrice(phone);

      // Search (Name, Brand, Chipset, Network, Budget phrase)
      // Search (Multi-token, Name, Brand, Chipset, Specs, Normalized, and Budget phrases)
      if (filters.searchQuery.trim()) {
        if (!matchesSearchQuery(phone, filters.searchQuery)) {
          return false;
        }
      }

      // Brand
      if (filters.selectedBrands.length > 0) {
        if (!filters.selectedBrands.includes(phone.brand)) return false;
      }

      // Price Range (Strictly enforced against actual purchasable phone price)
      if (
        phonePrice < filters.priceRange[0] ||
        phonePrice > filters.priceRange[1]
      ) {
        return false;
      }

      // PTA Approved Only
      if (filters.ptaApprovedOnly && phone.specs.ptaStatus !== 'PTA Approved') {
        return false;
      }

      // In Stock Only
      if (filters.inStockOnly && !phone.inStock) {
        return false;
      }

      // RAM
      if (filters.selectedRam.length > 0) {
        const hasMatchingRam = phone.variants.some((v) =>
          filters.selectedRam.some((ram) => v.ram.includes(ram))
        );
        if (!hasMatchingRam) return false;
      }

      // Storage
      if (filters.selectedStorage.length > 0) {
        const hasMatchingStorage = phone.variants.some((v) =>
          filters.selectedStorage.some((st) => v.storage.includes(st))
        );
        if (!hasMatchingStorage) return false;
      }

      return true;
    }).sort((a, b) => {
      // Numerical sort by actual effective price without in-stock priority inversion
      const priceA = getPhonePrice(a);
      const priceB = getPhonePrice(b);
      if (filters.sortBy === 'price-asc') return priceA - priceB;
      if (filters.sortBy === 'price-desc') return priceB - priceA;
      // Prioritize in-stock phones for other sort modes (popularity, discount, rating)
      if (a.inStock !== b.inStock) {
        return a.inStock ? -1 : 1;
      }
      if (filters.sortBy === 'discount') return b.discountPercent - a.discountPercent;
      if (filters.sortBy === 'rating') return b.rating - a.rating;

      // When search query is active, rank exact / starting name matches and brand matches first
      if (filters.searchQuery.trim()) {
        const cleanLower = filters.searchQuery.trim().toLowerCase();
        const aName = a.name.toLowerCase();
        const bName = b.name.toLowerCase();
        if (aName === cleanLower && bName !== cleanLower) return -1;
        if (bName === cleanLower && aName !== cleanLower) return 1;
        const aStarts = aName.startsWith(cleanLower);
        const bStarts = bName.startsWith(cleanLower);
        if (aStarts && !bStarts) return -1;
        if (!aStarts && bStarts) return 1;
        const aBrand = a.brand.toLowerCase() === cleanLower;
        const bBrand = b.brand.toLowerCase() === cleanLower;
        if (aBrand && !bBrand) return -1;
        if (!aBrand && bBrand) return 1;
      }

      // Default: popularity
      return b.reviewCount - a.reviewCount;
    });
  }, [filters, catalog]);

  // Currently displayed slice
  const displayedPhones = filteredPhones.slice(0, visibleCount);
  const inStockCount = useMemo(() => filteredPhones.filter((p) => p.inStock).length, [filteredPhones]);

  // Cart operations (Memoized with useCallback for 60fps rendering performance)
  const handleAddToCart = useCallback((
    phone: Smartphone,
    variant: SmartphoneVariant,
    color: SmartphoneColor
  ) => {
    setCartItems((prev) => {
      const existing = prev.find(
        (item) =>
          item.phone.id === phone.id &&
          item.selectedVariant.id === variant.id &&
          item.selectedColor.name === color.name
      );
      if (existing) {
        return prev.map((item) =>
          item === existing ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prev,
        {
          phone,
          selectedColor: color,
          selectedVariant: variant,
          quantity: 1,
        },
      ];
    });
    setIsCartOpen(true);
  }, []);

  const handleQuickBuy = useCallback((
    phone: Smartphone,
    variant: SmartphoneVariant,
    color: SmartphoneColor
  ) => {
    setQuickBuyPhone(phone);
    setQuickBuyVariant(variant);
    setQuickBuyColor(color);
    setIsQuickBuyOpen(true);
  }, []);

  // Compare operations (Memoized)
  const handleToggleCompare = useCallback((phone: Smartphone) => {
    setComparingPhones((prev) => {
      const exists = prev.find((p) => p.id === phone.id);
      if (exists) {
        return prev.filter((p) => p.id !== phone.id);
      }
      if (prev.length >= 3) {
        alert('You can compare a maximum of 3 mobiles at a time.');
        return prev;
      }
      return [...prev, phone];
    });
  }, []);

  const handleSelectBrand = useCallback((brand: string) => {
    setFilters((prev) => {
      const isSameBrandAlreadyActive =
        prev.selectedBrands.length === 1 && prev.selectedBrands[0] === brand;
      return {
        ...prev,
        selectedBrands:
          brand === 'All Brands' || isSameBrandAlreadyActive ? [] : [brand],
        searchQuery: '', // Clear conflicting search query so brand products are instantly visible
        specFilter: undefined, // Clear spec filter
      };
    });

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (brand === 'All Brands') {
        url.searchParams.delete('brand');
      } else {
        url.searchParams.set('brand', brand);
      }
      url.searchParams.delete('search');
      url.searchParams.delete('q');
      url.searchParams.delete('query');
      window.history.replaceState(null, '', url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : ''));
    }

    setTimeout(() => {
      const catalogEl = document.getElementById('catalog');
      if (catalogEl) {
        catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  }, []);

  const handleSelectCategory = useCallback((categoryId: string) => {
    setFilters((prev) => {
      const isAlreadyActive = prev.selectedCategory === categoryId;
      const nextCategory = isAlreadyActive ? undefined : categoryId;
      return {
        ...prev,
        selectedCategory: nextCategory,
        selectedBrands: [], // Clear locked brands so products for the new category display
        searchQuery: '',
      };
    });

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (categoryId) {
        url.searchParams.set('category', categoryId);
      } else {
        url.searchParams.delete('category');
      }
      url.searchParams.delete('search');
      window.history.replaceState(null, '', url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : ''));
    }

    setTimeout(() => {
      const catalogEl = document.getElementById('catalog');
      if (catalogEl) {
        catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  }, []);

  const handleFilterBudget = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      selectedBrands: [],
      priceRange: [0, 35000],
      searchQuery: '',
      specFilter: undefined,
    }));
    const catalogEl = document.getElementById('catalog');
    if (catalogEl) {
      catalogEl.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  const handleFilterKeypad = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      selectedBrands: ['Nokia', 'Itel'],
      priceRange: [0, 700000],
      searchQuery: '',
      specFilter: undefined,
    }));
    const catalogEl = document.getElementById('catalog');
    if (catalogEl) {
      catalogEl.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  const handleSearch = useCallback((query: string) => {
    const clean = sanitizeText(query, 100).trim();
    setFilters((prev) => ({
      ...prev,
      searchQuery: clean,
      selectedBrands: [], // Clear previously locked brand filters so the search isn't blocked!
      priceRange: [0, 700000],
      specFilter: undefined,
    }));

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (clean) {
        url.searchParams.set('search', clean);
        url.searchParams.delete('q');
        url.searchParams.delete('query');
      } else {
        url.searchParams.delete('search');
        url.searchParams.delete('q');
        url.searchParams.delete('query');
      }
      url.hash = 'catalog';
      window.history.pushState({}, '', url.toString());
    }

    setTimeout(() => {
      const catalogEl = document.getElementById('catalog');
      if (catalogEl) {
        catalogEl.scrollIntoView({ behavior: 'smooth' });
      }
    }, 50);
  }, []);

  const handleResetAllFilters = useCallback(() => {
    setFilters({
      searchQuery: '',
      selectedCategory: undefined,
      selectedBrands: [],
      priceRange: [0, 700000],
      selectedRam: [],
      selectedStorage: [],
      ptaApprovedOnly: false,
      inStockOnly: false,
      sortBy: 'popularity',
      specFilter: undefined,
    });
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.search = '';
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const handleClearFilter = (key: string, val?: string) => {
    if (key === 'brand' && val) {
      setFilters((prev) => ({
        ...prev,
        selectedBrands: prev.selectedBrands.filter((b) => b !== val),
      }));
    } else if (key === 'search') {
      setFilters((prev) => ({ ...prev, searchQuery: '' }));
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('search');
        url.searchParams.delete('q');
        url.searchParams.delete('query');
        window.history.replaceState({}, '', url.toString());
      }
    } else if (key === 'category') {
      setFilters((prev) => ({ ...prev, selectedCategory: undefined }));
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('category');
        window.history.replaceState({}, '', url.toString());
      }
    } else if (key === 'ram' && val) {
      setFilters((prev) => ({
        ...prev,
        selectedRam: prev.selectedRam.filter((r) => r !== val),
      }));
    } else if (key === 'storage' && val) {
      setFilters((prev) => ({
        ...prev,
        selectedStorage: prev.selectedStorage.filter((s) => s !== val),
      }));
    } else if (key === 'pta') {
      setFilters((prev) => ({ ...prev, ptaApprovedOnly: false }));
    } else if (key === 'inStock') {
      setFilters((prev) => ({ ...prev, inStockOnly: false }));
    } else if (key === 'price') {
      setFilters((prev) => ({ ...prev, priceRange: [0, 700000] }));
    } else if (key === 'spec') {
      setFilters((prev) => ({ ...prev, specFilter: undefined }));
    }
  };

  const hasActiveFilters =
    Boolean(filters.selectedCategory) ||
    filters.searchQuery.trim() !== '' ||
    filters.selectedBrands.length > 0 ||
    filters.selectedRam.length > 0 ||
    filters.selectedStorage.length > 0 ||
    filters.ptaApprovedOnly ||
    filters.inStockOnly ||
    filters.priceRange[0] > 0 ||
    filters.priceRange[1] < 700000 ||
    Boolean(filters.specFilter);

  return (
    <div className="min-h-screen bg-[#f1f3f6] text-slate-900 flex flex-col font-sans w-full max-w-full overflow-x-hidden">
      {/* PriceOye Inspired Navbar */}
      <Navbar
        compareCount={comparingPhones.length}
        cartCount={cartItems.reduce((acc, item) => acc + item.quantity, 0)}
        onOpenCompare={() => setIsCompareModalOpen(true)}
        onOpenCart={() => setIsCartOpen(true)}
        onSelectBrand={handleSelectBrand}
        onSelectCategory={handleSelectCategory}
        selectedCategory={filters.selectedCategory}
        onSearch={handleSearch}
        initialSearchQuery={filters.searchQuery}
        activeBrand={
          filters.selectedBrands.length === 1
            ? filters.selectedBrands[0]
            : 'All Brands'
        }
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-5">
        {/* Hero Banner Showcase */}
        <HeroBanner
          onQuickFilter={handleSelectBrand}
          onFilterBudget={handleFilterBudget}
          onFilterKeypad={handleFilterKeypad}
          onOpenEMIModal={() => setActivePolicyModal('installments')}
        />

        {/* PriceOye Inspired: Shop by Brand Avatar Grid */}
        <section className="mt-8">
          <div className="flex items-center justify-between mb-3 px-1">
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-950 tracking-tight font-sans">
                Shop by Brand
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Official Pakistani PTA DIRBS compliant stock from top manufacturers
              </p>
            </div>
            <button
              onClick={() => handleSelectBrand('All Brands')}
              className="text-xs font-bold text-[#136ab5] hover:text-[#48afff] transition-colors cursor-pointer"
            >
              View All Brands →
            </button>
          </div>

          <div className="flex sm:grid sm:grid-cols-5 lg:grid-cols-10 gap-2.5 sm:gap-3 overflow-x-auto pb-2 sm:pb-0 scrollbar-none">
            {[
              { name: 'Apple', logo: '', color: 'bg-black text-white' },
              { name: 'Samsung', logo: 'SAMSUNG', color: 'bg-[#1428a0] text-white' },
              { name: 'Xiaomi', logo: 'mi', color: 'bg-[#ff6900] text-white' },
              { name: 'Infinix', logo: 'INFINIX', color: 'bg-black text-[#00b050]' },
              { name: 'Tecno', logo: 'TECNO', color: 'bg-[#0033a0] text-white' },
              { name: 'Vivo', logo: 'vivo', color: 'bg-[#0047ba] text-white' },
              { name: 'Oppo', logo: 'OPPO', color: 'bg-[#008544] text-white' },
              { name: 'Realme', logo: 'realme', color: 'bg-[#ffc915] text-black' },
              { name: 'Nokia', logo: 'NOKIA', color: 'bg-[#124191] text-white' },
              { name: 'Itel', logo: 'itel', color: 'bg-[#d32f2f] text-white' },
            ].map((b) => {
              const isSelected = filters.selectedBrands.includes(b.name);
              const count = catalog.filter((p) => p.brand.toLowerCase() === b.name.toLowerCase()).length;
              return (
                <button
                  key={b.name}
                  onClick={() => handleSelectBrand(b.name)}
                  className={`group shrink-0 min-w-[86px] sm:min-w-0 flex flex-col items-center justify-center p-2.5 sm:p-3 rounded-2xl bg-white border transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'border-[#48afff] ring-2 ring-[#48afff]/30 shadow-md bg-sky-50/40'
                      : 'border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.03)] hover:border-[#48afff] hover:shadow-lg hover:-translate-y-1'
                  }`}
                >
                  <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center font-black text-xs shadow-xs group-hover:scale-110 transition-transform ${b.color}`}>
                    {b.name === 'Apple' ? '' : b.name === 'Xiaomi' ? 'mi' : b.name.slice(0, 3).toUpperCase()}
                  </div>
                  <span className={`text-[11px] sm:text-xs font-bold mt-1.5 sm:mt-2 truncate transition-colors ${
                    isSelected ? 'text-[#136ab5]' : 'text-slate-800 group-hover:text-[#136ab5]'
                  }`}>
                    {b.name}
                  </span>
                  <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium">
                    {count} {count === 1 ? 'model' : 'models'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* PriceOye Inspired: Shop by Budget Rail */}
        <section className="mt-5 p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase text-slate-500 tracking-wider">
              Shop by Budget:
            </span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {[
              { label: 'All Budgets', range: [0, 700000] },
              { label: 'Under 35,000', range: [0, 35000] },
              { label: '35,000 - 45,000', range: [35000, 45000] },
              { label: '45,000 - 65,000', range: [45000, 65000] },
              { label: '65,000 - 100,000', range: [65000, 100000] },
              { label: '100,000 - 150,000', range: [100000, 150000] },
              { label: '150,000 & Above', range: [150000, 700000] },
            ].map((budget) => {
              const isSelected =
                filters.priceRange[0] === budget.range[0] &&
                filters.priceRange[1] === budget.range[1];
              return (
                <button
                  key={budget.label}
                  onClick={() => {
                    setFilters((prev) => ({
                      ...prev,
                      priceRange: [budget.range[0], budget.range[1]],
                      selectedBrands: [],
                    }));
                    const cat = document.getElementById('catalog');
                    if (cat) cat.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`btn-press whitespace-nowrap text-xs font-bold px-3.5 py-1.5 rounded-full transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#0b3c68] text-white shadow-sm ring-2 ring-[#0b3c68]/30'
                      : 'bg-[#f1f3f6] hover:bg-slate-200/80 text-slate-800 hover:text-slate-950 border border-slate-200/80'
                  }`}
                >
                  {budget.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* PriceOye Flash Deals & Price Drops Bar with Live Countdown Timer */}
        <section className="mt-8 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.04)] relative overflow-hidden transition-all duration-300">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#fef3eb] border border-[#fcd5b8] text-[#f47708] flex items-center justify-center flex-shrink-0 animate-soft-bounce">
                <Flame className="w-5 h-5 fill-[#f47708] stroke-[#f47708] animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg sm:text-xl font-black text-slate-950 tracking-tight font-sans">
                    Flash Deals &amp; Price Drops
                  </h3>
                  <span className="relative flex items-center gap-1.5 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-[#fef3eb] text-[#f47708] border border-[#fcd5b8]">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#f88b2a] opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-[#f47708]"></span>
                    </span>
                    Up to 40% OFF
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verified distributor prices with maximum savings across Pakistan.
                </p>
              </div>
            </div>

            {/* Live Countdown Pill */}
            <FlashSaleCountdown />
          </div>

          {/* Flash Deal Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
            {flashSalePhones.map((phone) => (
              <PhoneCard
                key={phone.id}
                phone={phone}
                isComparing={comparingPhones.some((p) => p.id === phone.id)}
                onToggleCompare={handleToggleCompare}
                onAddToCart={handleAddToCart}
                onQuickBuy={handleQuickBuy}
              />
            ))}
          </div>
        </section>

        {/* Main Catalog Section */}
        <section id="catalog" className="pt-10">
          {/* Section Header & Sort */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 gap-4 border-b border-slate-200">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 font-sans">
                  {filters.selectedCategory
                    ? `${STORE_CATEGORIES.find((c) => c.id === filters.selectedCategory)?.name || 'Products'} Catalog`
                    : 'Mobile Phones & Accessories Catalog'}
                </h2>
                <span className="px-3 py-1 rounded-full text-xs font-black bg-sky-100 text-[#136ab5] border border-sky-200">
                  {filteredPhones.length} {filters.selectedCategory ? 'Items' : 'Verified Products'}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5 shadow-xs">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  {inStockCount} In Stock &amp; Ready to Order
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Official stock with brand warranties, 0% EMI installments, and Open-Parcel delivery across Pakistan.
              </p>
            </div>

            {/* Controls: Universal Filters Trigger & Sort By */}
            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
              <button
                onClick={() => setIsMobileFiltersOpen(true)}
                className="btn-press flex items-center gap-2 px-4 py-2 sm:py-2.5 rounded-full text-xs font-bold bg-[#0b3c68] hover:bg-[#072847] text-white cursor-pointer shadow-sm hover:shadow-md transition-all shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-sky-300" />
                <span>Filters</span>
                {(filters.selectedBrands.length +
                  (filters.ptaApprovedOnly ? 1 : 0) +
                  (filters.inStockOnly ? 1 : 0) +
                  filters.selectedRam.length +
                  filters.selectedStorage.length +
                  (filters.priceRange[0] > 0 || filters.priceRange[1] < 700000 ? 1 : 0)) > 0 && (
                  <span className="w-5 h-5 rounded-full bg-[#f88b2a] text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                    {filters.selectedBrands.length +
                      (filters.ptaApprovedOnly ? 1 : 0) +
                      (filters.inStockOnly ? 1 : 0) +
                      filters.selectedRam.length +
                      filters.selectedStorage.length +
                      (filters.priceRange[0] > 0 || filters.priceRange[1] < 700000 ? 1 : 0)}
                  </span>
                )}
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-slate-400 font-bold hidden sm:inline">
                  Sort By:
                </span>
                <select
                  value={filters.sortBy}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      sortBy: e.target.value as FilterState['sortBy'],
                    }))
                  }
                  className="px-4 py-2 rounded-full text-xs font-bold bg-white border border-slate-200 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#48afff] cursor-pointer shadow-sm"
                >
                  <option value="popularity">Most Popular</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="discount">Highest Discount</option>
                  <option value="rating">Top Customer Rated</option>
                </select>
              </div>
            </div>
          </div>

          {/* Quick Filter Horizontal Rail */}
          <div className="flex items-center gap-2 overflow-x-auto py-3 scrollbar-none border-b border-slate-200/80">
            <button
              onClick={() => {
                setFilters((prev) => ({
                  ...prev,
                  selectedBrands: [],
                  ptaApprovedOnly: false,
                  inStockOnly: false,
                  priceRange: [0, 700000],
                  specFilter: undefined,
                  searchQuery: '',
                }));
              }}
              className={`btn-press whitespace-nowrap text-xs font-bold px-3.5 py-1.5 rounded-full transition-all cursor-pointer ${
                filters.selectedBrands.length === 0 &&
                !filters.ptaApprovedOnly &&
                !filters.inStockOnly &&
                !filters.specFilter &&
                !filters.searchQuery
                  ? 'bg-[#0b3c68] text-white shadow-xs'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              All Mobiles ({catalog.length})
            </button>

            <button
              onClick={() => {
                setFilters((prev) => ({
                  ...prev,
                  ptaApprovedOnly: !prev.ptaApprovedOnly,
                }));
              }}
              className={`btn-press whitespace-nowrap text-xs font-bold px-3.5 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                filters.ptaApprovedOnly
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>100% PTA Approved</span>
            </button>

            <button
              onClick={() => {
                setFilters((prev) => ({
                  ...prev,
                  inStockOnly: !prev.inStockOnly,
                }));
              }}
              className={`btn-press whitespace-nowrap text-xs font-bold px-3.5 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                filters.inStockOnly
                  ? 'bg-[#136ab5] text-white shadow-xs'
                  : 'bg-white hover:bg-sky-50 text-[#136ab5] border border-sky-200'
              }`}
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>In Stock Only ({inStockCount})</span>
            </button>

            <button
              onClick={handleFilterKeypad}
              className={`btn-press whitespace-nowrap text-xs font-bold px-3.5 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                filters.selectedBrands.includes('Nokia') && filters.selectedBrands.includes('Itel')
                  ? 'bg-[#136ab5] text-white shadow-xs'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              <PhoneIcon className="w-3.5 h-3.5 text-slate-500" />
              <span>Keypad Phones (22)</span>
            </button>

            <button
              onClick={() => {
                setFilters((prev) => ({
                  ...prev,
                  searchQuery: prev.searchQuery === '5G' ? '' : '5G',
                }));
              }}
              className={`btn-press whitespace-nowrap text-xs font-bold px-3.5 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                filters.searchQuery === '5G'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-white hover:bg-purple-50 text-purple-700 border border-purple-200'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>5G Mobiles</span>
            </button>

            <button
              onClick={() => {
                setFilters((prev) => ({
                  ...prev,
                  specFilter: prev.specFilter === '120hz-amoled' ? undefined : '120hz-amoled',
                }));
              }}
              className={`btn-press whitespace-nowrap text-xs font-bold px-3.5 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                filters.specFilter === '120hz-amoled'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-white hover:bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>120Hz AMOLED</span>
            </button>

            <button
              onClick={() => setIsMobileFiltersOpen(true)}
              className="btn-press whitespace-nowrap text-xs font-bold px-3.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 flex items-center gap-1 ml-auto cursor-pointer shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#0b3c68]" />
              <span>More Filters...</span>
            </button>
          </div>

          {/* Active Filter Chips Bar */}
          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-2 py-3.5 border-b border-slate-200">
              <span className="text-xs text-slate-400 font-bold mr-1">Active:</span>

              {filters.selectedCategory && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-100 text-[#136ab5] border border-sky-200 shadow-2xs">
                  Category: {STORE_CATEGORIES.find((c) => c.id === filters.selectedCategory)?.name || filters.selectedCategory}
                  <button onClick={() => handleClearFilter('category')} aria-label="Remove category filter" className="hover:text-rose-600 p-0.5 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {filters.searchQuery.trim() && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-[#136ab5] border border-sky-200">
                  Search: &quot;{filters.searchQuery}&quot;
                  <button onClick={() => handleClearFilter('search')} aria-label="Remove search filter" className="hover:text-[#0b4372] p-0.5 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {filters.selectedBrands.map((b) => (
                <span key={b} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white text-slate-800 border border-slate-200 shadow-2xs">
                  {b}
                  <button onClick={() => handleClearFilter('brand', b)} aria-label={`Remove brand filter ${b}`} className="hover:text-rose-600 p-0.5 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}

              {(filters.priceRange[0] > 0 || filters.priceRange[1] < 700000) && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white text-slate-800 border border-slate-200 shadow-2xs">
                  {filters.priceRange[0] > 0 && filters.priceRange[1] < 700000
                    ? `${formatPKR(filters.priceRange[0])} - ${formatPKR(filters.priceRange[1])}`
                    : filters.priceRange[0] > 0
                    ? `From ${formatPKR(filters.priceRange[0])}`
                    : `Up to ${formatPKR(filters.priceRange[1])}`}
                  <button onClick={() => handleClearFilter('price')} aria-label="Remove price filter" className="hover:text-rose-600 p-0.5 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {filters.selectedRam.map((r) => (
                <span key={r} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white text-slate-800 border border-slate-200 shadow-2xs">
                  RAM: {r}
                  <button onClick={() => handleClearFilter('ram', r)} aria-label={`Remove RAM filter ${r}`} className="hover:text-rose-600 p-0.5 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}

              {filters.selectedStorage.map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white text-slate-800 border border-slate-200 shadow-2xs">
                  Storage: {s}
                  <button onClick={() => handleClearFilter('storage', s)} aria-label={`Remove storage filter ${s}`} className="hover:text-rose-600 p-0.5 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}

              {filters.ptaApprovedOnly && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs">
                  PTA Approved Only
                  <button onClick={() => handleClearFilter('pta')} aria-label="Remove PTA Approved filter" className="hover:text-emerald-950 p-0.5 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {filters.inStockOnly && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-[#136ab5] border border-sky-200 shadow-2xs">
                  In Stock Only
                  <button onClick={() => handleClearFilter('inStock')} aria-label="Remove In Stock filter" className="hover:text-[#0b4372] p-0.5 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {filters.specFilter && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-[#136ab5] border border-sky-200 shadow-2xs">
                  Spec: {filters.specFilter === '120hz-amoled' ? '120Hz AMOLED Displays' : filters.specFilter}
                  <button onClick={() => handleClearFilter('spec')} aria-label="Remove display spec filter" className="hover:text-[#0b4372] p-0.5 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              <button
                onClick={handleResetAllFilters}
                className="text-xs text-rose-600 hover:underline font-bold ml-auto cursor-pointer"
              >
                Clear All
              </button>
            </div>
          )}

          {/* Catalog Layout: Full-Width 4-Column Balanced Grid (No empty left space) */}
          <div className="w-full mt-6">
            {filteredPhones.length > 0 ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
                    {displayedPhones.map((phone, index) => (
                      <React.Fragment key={phone.id}>
                        {/* Section Divider when list transitions to out-of-stock items */}
                        {!phone.inStock && (index === 0 || displayedPhones[index - 1]?.inStock) && (
                          <div className="col-span-full my-6 p-4 sm:p-5 rounded-3xl bg-slate-100 border border-slate-200/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 text-slate-600 flex items-center justify-center flex-shrink-0 text-base font-bold shadow-xs">
                                📦
                              </div>
                              <div>
                                <h4 className="text-sm font-extrabold text-slate-950">
                                  Currently Out-of-Stock Models (Archive &amp; Next Batch)
                                </h4>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  The models below are temporarily out of stock. All in-stock models are prioritized above.
                                </p>
                              </div>
                            </div>
                            <span className="px-3 py-1 rounded-full bg-white text-slate-700 text-[11px] font-bold border border-slate-200">
                              Subsequent Pages
                            </span>
                          </div>
                        )}
                        <PhoneCard
                          phone={phone}
                          isComparing={comparingPhones.some((p) => p.id === phone.id)}
                          onToggleCompare={handleToggleCompare}
                          onAddToCart={handleAddToCart}
                          onQuickBuy={handleQuickBuy}
                          priority={index < 4}
                        />
                        {/* Banner 1: S24 Ultra & Galaxy AI Spotlight */}
                        {index === 5 && (
                          <CatalogBannerS24Ultra onSelectBrand={handleSelectBrand} />
                        )}
                        {/* Banner 2: Dual Split Promo Cards (Budget Kings & Keypad Classics) */}
                        {index === 11 && (
                          <CatalogBannerDualCards
                            onSelectBrand={handleSelectBrand}
                            onFilterBudget={handleFilterBudget}
                            onFilterKeypad={handleFilterKeypad}
                          />
                        )}
                        {/* Banner 3: 0% Markup Bank EMI Installments */}
                        {index === 17 && (
                          <CatalogBannerBankEMI
                            onOpenEMIModal={() => setActivePolicyModal('installments')}
                          />
                        )}
                        {/* Banner 4: Open-Parcel Cash on Delivery Guarantee */}
                        {index === 23 && (
                          <CatalogBannerOpenParcel />
                        )}
                      </React.Fragment>
                    ))}
                  </div>

                  {/* Fallback guarantee banner for short lists */}
                  {displayedPhones.length < 6 && (
                    <div className="mt-6">
                      <CatalogBannerOpenParcel />
                    </div>
                  )}

                  {/* Load More Pagination Bar */}
                  {filteredPhones.length > visibleCount && (
                    <div className="mt-10 p-6 sm:p-8 bg-white rounded-3xl border border-slate-200 text-center space-y-4 shadow-sm">
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 font-medium">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                          {`Front page: ${Math.min(displayedPhones.length, inStockCount)} Available In-Stock Mobiles`}
                        </span>
                        <span>
                          Showing <strong className="text-slate-950 font-bold">{displayedPhones.length}</strong> of{' '}
                          <strong className="text-slate-950 font-bold">{filteredPhones.length}</strong> mobile phones
                        </span>
                      </div>
                      <div className="w-full max-w-xs mx-auto bg-slate-100 h-2.5 rounded-full overflow-hidden">
                        <div
                          className="bg-[#48afff] h-full transition-all duration-300"
                          style={{
                            width: `${(displayedPhones.length / filteredPhones.length) * 100}%`,
                          }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        <button
                          onClick={() => setVisibleCount((prev) => prev + 24)}
                          className="px-6 py-3 rounded-full bg-[#48afff] hover:bg-[#229eff] text-white text-xs sm:text-sm font-black shadow-md shadow-[#48afff]/25 cursor-pointer btn-press btn-shimmer"
                        >
                          Load Next 24 Mobiles (Page {Math.floor(displayedPhones.length / 24) + 1})
                        </button>
                        <button
                          onClick={() => setVisibleCount(filteredPhones.length)}
                          className="px-5 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-bold cursor-pointer border border-slate-200 btn-press"
                        >
                          View All ({filteredPhones.length})
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center p-12 bg-white rounded-3xl border border-slate-200 text-center shadow-sm">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3 animate-soft-bounce">
                    <Filter className="w-6 h-6 stroke-[1.5]" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-950">
                    No mobile phones match these criteria
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm">
                    Try adjusting your price slider or resetting brand and RAM filters.
                  </p>
                  <button
                    onClick={handleResetAllFilters}
                    className="mt-4 px-6 py-2.5 rounded-full bg-[#48afff] hover:bg-[#229eff] text-white text-xs font-black transition-colors cursor-pointer btn-press"
                  >
                    Reset All Filters
                  </button>
                </div>
              )}
          </div>
        </section>

        {/* Customer Assurances & Official Policies Section */}
        <section id="policies" className="mt-16 pt-12 border-t border-slate-200 scroll-mt-24">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-100 text-[#136ab5] text-xs font-bold uppercase tracking-wider mb-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#136ab5]" />
              100% Customer Protection
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 font-sans tracking-tight">
              Customer Assurances &amp; Official Policies
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-2">
              Online mobile shopping in Pakistan requires rock-solid confidence. Explore our complete policies or click any assurance for full details.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* 1. Open Parcel */}
            <div
              id="open-parcel"
              onClick={() => setActivePolicyModal('open-parcel')}
              className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm space-y-3 cursor-pointer card-hover-fx group scroll-mt-24"
            >
              <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-100 text-[#136ab5] flex items-center justify-center group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300">
                <PackageCheck className="w-6 h-6 stroke-[2.2]" />
              </div>
              <h3 className="text-sm font-bold text-slate-950 flex items-center justify-between font-sans">
                <span className="group-hover:text-[#136ab5] transition-colors">Open-Parcel Delivery Policy</span>
                <ArrowRight className="w-4 h-4 text-[#136ab5] group-hover:translate-x-1.5 transition-transform" />
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                When the courier rider arrives, open the flyer and inspect the phone box and factory seals before paying cash. 100% scam-free doorstep inspection.
              </p>
              <Link
                href="/policies#open-parcel"
                onClick={(e) => e.stopPropagation()}
                className="pt-2 text-xs font-bold text-[#136ab5] flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span>View Full Open-Parcel Policy</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 2. PTA DIRBS */}
            <div
              id="pta-guide"
              onClick={() => setActivePolicyModal('pta-guide')}
              className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm space-y-3 cursor-pointer card-hover-fx group scroll-mt-24"
            >
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300">
                <ShieldCheck className="w-6 h-6 stroke-[2.2]" />
              </div>
              <h3 className="text-sm font-bold text-slate-950 flex items-center justify-between font-sans">
                <span className="group-hover:text-emerald-700 transition-colors">PTA DIRBS Verification Guide</span>
                <ArrowRight className="w-4 h-4 text-emerald-600 group-hover:translate-x-1.5 transition-transform" />
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Every mobile is registered with Pakistan Telecommunication Authority (DIRBS) with full customs tax cleared for lifetime SIM validity.
              </p>
              <Link
                href="/policies#pta-guide"
                onClick={(e) => e.stopPropagation()}
                className="pt-2 text-xs font-bold text-emerald-600 flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span>View DIRBS Verification Guide</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 3. 0% EMI Installments */}
            <div
              id="installments"
              onClick={() => setActivePolicyModal('installments')}
              className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm space-y-3 cursor-pointer card-hover-fx group scroll-mt-24"
            >
              <div className="w-11 h-11 rounded-2xl bg-purple-50 border border-purple-200 text-purple-700 flex items-center justify-center group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300">
                <CreditCard className="w-6 h-6 stroke-[2.2]" />
              </div>
              <h3 className="text-sm font-bold text-slate-950 flex items-center justify-between font-sans">
                <span className="group-hover:text-purple-700 transition-colors">0% Markup EMI Installments</span>
                <ArrowRight className="w-4 h-4 text-purple-600 group-hover:translate-x-1.5 transition-transform" />
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Flexible 3, 6, and 12-month zero-interest financing on Meezan Bank, Bank Alfalah, Faysal Bank, and Silkbank credit cards.
              </p>
              <Link
                href="/policies#installments"
                onClick={(e) => e.stopPropagation()}
                className="pt-2 text-xs font-bold text-purple-600 flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span>View 0% EMI Terms &amp; Banks</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 4. Official Brand Warranty */}
            <div
              id="warranty"
              onClick={() => setActivePolicyModal('warranty')}
              className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm space-y-3 cursor-pointer card-hover-fx group scroll-mt-24"
            >
              <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300">
                <Award className="w-6 h-6 stroke-[2.2]" />
              </div>
              <h3 className="text-sm font-bold text-slate-950 flex items-center justify-between font-sans">
                <span className="group-hover:text-indigo-700 transition-colors">1-Year Official Brand Warranty</span>
                <ArrowRight className="w-4 h-4 text-indigo-600 group-hover:translate-x-1.5 transition-transform" />
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Official service center support across Karachi, Lahore, Islamabad, Faisalabad, and Multan (Samsung, Mercantile, Carlcare, Airlink).
              </p>
              <Link
                href="/policies#warranty"
                onClick={(e) => e.stopPropagation()}
                className="pt-2 text-xs font-bold text-indigo-600 flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span>View Warranty Claim Centers</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 5. COD Terms */}
            <div
              id="cod-terms"
              onClick={() => setActivePolicyModal('cod-terms')}
              className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm space-y-3 cursor-pointer card-hover-fx group scroll-mt-24"
            >
              <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300">
                <Truck className="w-6 h-6 stroke-[2.2]" />
              </div>
              <h3 className="text-sm font-bold text-slate-950 flex items-center justify-between font-sans">
                <span className="group-hover:text-amber-700 transition-colors">Cash on Delivery Terms</span>
                <ArrowRight className="w-4 h-4 text-amber-600 group-hover:translate-x-1.5 transition-transform" />
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Free shipping on all orders over Rs. 2,000. Express 24-48h courier dispatch via TCS Express, Leopards, and PostEx nationwide.
              </p>
              <Link
                href="/policies#cod-terms"
                onClick={(e) => e.stopPropagation()}
                className="pt-2 text-xs font-bold text-amber-600 flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span>View Full COD Shipping Terms</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 6. 7-Day Replacement Guarantee */}
            <div
              id="replacement-guarantee"
              onClick={() => setActivePolicyModal('replacement-guarantee')}
              className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm space-y-3 cursor-pointer card-hover-fx group scroll-mt-24"
            >
              <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300">
                <RotateCcw className="w-6 h-6 stroke-[2.2]" />
              </div>
              <h3 className="text-sm font-bold text-slate-950 flex items-center justify-between font-sans">
                <span className="group-hover:text-rose-700 transition-colors">7-Day Replacement Guarantee</span>
                <ArrowRight className="w-4 h-4 text-rose-600 group-hover:translate-x-1.5 transition-transform" />
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Out-of-the-box hardware defect protection. Quick WhatsApp hassle-free replacement process within 7 days of parcel delivery.
              </p>
              <Link
                href="/policies#replacement-guarantee"
                onClick={(e) => e.stopPropagation()}
                className="pt-2 text-xs font-bold text-rose-600 flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span>View Replacement Terms</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 7. Privacy Policy & Security */}
            <div
              id="privacy-security"
              onClick={() => setActivePolicyModal('privacy-security')}
              className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm space-y-3 cursor-pointer card-hover-fx group scroll-mt-24 col-span-1 md:col-span-2 lg:col-span-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-slate-100 border border-slate-300 text-slate-800 flex items-center justify-center group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300">
                    <ShieldCheck className="w-6 h-6 stroke-[2.2]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-950 font-sans group-hover:text-[#136ab5] transition-colors">
                      Privacy Policy &amp; Bank-Grade Security
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      256-bit SSL encrypted transactions. Strictly zero spam policy. We never share customer phone numbers or CNIC information.
                    </p>
                  </div>
                </div>
                <Link
                  href="/policies#privacy-security"
                  className="px-4 py-2 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 self-start sm:self-center transition-colors"
                >
                  <span>Explore All 7 Policies</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Floating Comparison Drawer */}
      <ComparisonDock
        comparingPhones={comparingPhones}
        isOpenModal={isCompareModalOpen}
        onToggleModal={setIsCompareModalOpen}
        onRemovePhone={(id) =>
          setComparingPhones((prev) => prev.filter((p) => p.id !== id))
        }
        onClearAll={() => setComparingPhones([])}
        onSelectForCart={(phone) => {
          const inStockVariant = phone.variants.find((v) => v.inStock) || phone.variants[0];
          const inStockColor = phone.colors.find((c) => {
            if (c.inStock === false) return false;
            if (phone.colorStockMap && phone.colorStockMap[c.name] && !phone.colorStockMap[c.name].inStock) return false;
            return true;
          }) || phone.colors.find((c) => c.inStock !== false) || phone.colors[0];
          handleAddToCart(phone, inStockVariant, inStockColor);
        }}
      />

      {/* Slide-over Cart & Checkout */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cartItems}
        onUpdateQuantity={(idx, newQty) =>
          setCartItems((prev) => {
            if (newQty <= 0) return prev.filter((_, i) => i !== idx);
            return prev.map((item, i) =>
              i === idx ? { ...item, quantity: newQty } : item
            );
          })
        }
        onRemoveItem={(idx) =>
          setCartItems((prev) => prev.filter((_, i) => i !== idx))
        }
        onClearCart={() => setCartItems([])}
      />

      {/* Quick Purchase One-Click Order Modal */}
      <QuickPurchaseModal
        phone={quickBuyPhone}
        selectedVariant={quickBuyVariant}
        selectedColor={quickBuyColor}
        isOpen={isQuickBuyOpen}
        onClose={() => setIsQuickBuyOpen(false)}
      />

      {/* Footer */}
      <Footer />

      {/* Interactive Trust & Policies Informational Modal */}
      {activePolicyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="relative w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                {activePolicyModal === 'open-parcel' && <PackageCheck className="w-5 h-5 text-[#136ab5]" />}
                {activePolicyModal === 'pta-guide' && <ShieldCheck className="w-5 h-5 text-emerald-600" />}
                {activePolicyModal === 'warranty' && <Award className="w-5 h-5 text-indigo-600" />}
                {activePolicyModal === 'cod-terms' && <Truck className="w-5 h-5 text-amber-600" />}
                {activePolicyModal === 'installments' && <CreditCard className="w-5 h-5 text-purple-600" />}
                <h3 className="font-bold text-slate-950 text-base font-sans">
                  {activePolicyModal === 'open-parcel' && 'Open-Parcel Delivery Policy'}
                  {activePolicyModal === 'pta-guide' && 'PTA DIRBS Verification Guide'}
                  {activePolicyModal === 'warranty' && 'Official 1-Year Brand Warranty'}
                  {activePolicyModal === 'cod-terms' && 'Cash on Delivery (COD) Terms'}
                  {activePolicyModal === 'installments' && '0% Markup Installment Plans'}
                </h3>
              </div>
              <button
                onClick={() => setActivePolicyModal(null)}
                aria-label={activePolicyModal === 'installments' ? 'Close EMI modal' : 'Close policy details dialog'}
                title={activePolicyModal === 'installments' ? 'Close EMI modal' : 'Close dialog'}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 leading-relaxed space-y-3">
              {activePolicyModal === 'open-parcel' && (
                <>
                  <p className="font-bold text-slate-900">
                    Inspect before you pay! Zero risk, zero courier fraud.
                  </p>
                  <ol className="list-decimal pl-4 space-y-1.5">
                    <li>Rider brings the package to your doorstep.</li>
                    <li>Rider opens the flyer in front of you.</li>
                    <li>Verify the handset model, color, and box seal condition.</li>
                    <li>Pay cash or scan QR code only after you are 100% satisfied.</li>
                  </ol>
                  <p className="text-[11px] text-slate-400">
                    If anything is damaged or incorrect, hand it right back to the courier at zero cost to you.
                  </p>
                </>
              )}

              {activePolicyModal === 'pta-guide' && (
                <>
                  <p className="font-bold text-slate-900">
                    Every mobile phone in our 222-model catalog is 100% customs-duty cleared and PTA DIRBS approved.
                  </p>
                  <div className="bg-slate-100 p-3 rounded-2xl space-y-1 font-mono text-[11px] text-slate-800">
                    <div>1. Dial *#06# on the phone keypad to view IMEI</div>
                    <div>2. Send 15-digit IMEI via SMS to 8484</div>
                    <div>3. Or visit https://dirbs.pta.gov.pk</div>
                  </div>
                  <p>
                    Your status will read: <span className="font-bold text-emerald-700">&quot;IMEI is Compliant (PTA Approved)&quot;</span>. Never worry about sudden SIM blockage.
                  </p>
                </>
              )}

              {activePolicyModal === 'warranty' && (
                <>
                  <p className="font-bold text-slate-900">
                    Authorized brand service center network across Pakistan:
                  </p>
                  <ul className="list-disc pl-4 space-y-1">
                    <li><strong>Samsung:</strong> Official Samsung Care Centers nationwide.</li>
                    <li><strong>Apple:</strong> Mercantile &amp; FutureTech Authorized Centers.</li>
                    <li><strong>Xiaomi / Poco / Redmi:</strong> Airlink &amp; Smart Zone service hubs.</li>
                    <li><strong>Tecno &amp; Infinix:</strong> Carlcare service network.</li>
                    <li><strong>Vivo &amp; Oppo:</strong> Official Brand Centers in all major cities.</li>
                    <li><strong>Nokia &amp; Itel:</strong> HMD Global and authorized nationwide centers.</li>
                  </ul>
                  <p className="text-[11px] text-slate-400">
                    Your Hamza Phone Store invoice serves as your valid proof of purchase for all warranty claims.
                  </p>
                </>
              )}

              {activePolicyModal === 'installments' && (
                <>
                  <p className="font-bold text-slate-900">
                    0% Markup Installment Plans (Easy Monthly Installments):
                  </p>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>Available on credit cards of: <strong>Bank Alfalah, Meezan Bank, Faysal Bank, and Silkbank</strong>.</li>
                    <li>Select 3, 6, or 12-month tenure during checkout.</li>
                    <li>Zero hidden fees, 100% Shariah-compliant markup arrangements.</li>
                  </ul>
                </>
              )}
            </div>

            <button
              onClick={() => setActivePolicyModal(null)}
              className="w-full py-2.5 rounded-full bg-slate-950 text-white text-xs font-bold hover:bg-[#136ab5] transition-colors cursor-pointer"
            >
              Understood
            </button>
          </div>
        </div>
      )}

      {/* Universal Filter Slide-over Drawer (Mobile & Desktop) */}
      {isMobileFiltersOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex justify-end animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-200">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/80 shrink-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#0b3c68] dark:text-[#48afff]" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Filter Smartphones ({filteredPhones.length})
                </h3>
              </div>
              <button
                onClick={() => setIsMobileFiltersOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Filter Options */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <FilterSidebar
                filters={filters}
                setFilters={setFilters}
                totalCount={catalog.length}
                filteredCount={filteredPhones.length}
              />
            </div>

            {/* Sticky Action Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shrink-0">
              <button
                onClick={() => setIsMobileFiltersOpen(false)}
                className="w-full py-3.5 rounded-2xl bg-[#0b3c68] hover:bg-[#072847] text-white text-xs font-black shadow-md btn-press cursor-pointer flex items-center justify-center gap-2"
              >
                <span>View {filteredPhones.length} Filtered Mobiles</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-500 font-bold">
          Loading Hamza Phone Store Catalog...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
