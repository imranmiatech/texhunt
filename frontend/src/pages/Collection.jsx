import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ShopContext } from "../context/ShopContext";
import { assets } from "../assets/assets";
import Title from "../components/Title";
import ProductItem from "../components/ProductItem";

const Collection = () => {
  const { products, search, showSearch, backendUrl, currency } = useContext(ShopContext);
  const [showFilter, setShowFilter] = useState(false);
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState([]);
  const [subCategory, setSubCategory] = useState([]);
  const [sortType, setSortType] = useState("relevant");

  // Price range filter state
  const [catalogBounds, setCatalogBounds] = useState({ min: 0, max: 0 });
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  const toggleCategory = (e) => {
    const val = e.target.value;
    setCategory((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val]
    );
  };

  const toggleSubCategory = (e) => {
    const val = e.target.value;
    setSubCategory((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val]
    );
  };

  const applyClientFallback = useCallback(() => {
    const baseList = Array.isArray(products) ? products.slice() : [];
    const prices = baseList
      .map((p) => Number(p.price))
      .filter((p) => Number.isFinite(p));
    if (prices.length > 0) {
      setCatalogBounds({
        min: Math.min(...prices),
        max: Math.max(...prices),
      });
    }

    let list = baseList;
    if (showSearch && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((item) => String(item.name || "").toLowerCase().includes(q));
    }
    if (category.length > 0) {
      list = list.filter((item) => category.includes(item.category));
    }
    if (subCategory.length > 0) {
      list = list.filter((item) => subCategory.includes(item.subCategory));
    }

    const parsedMin = minPrice !== "" ? Number(minPrice) : null;
    const parsedMax = maxPrice !== "" ? Number(maxPrice) : null;
    let lower = parsedMin !== null && Number.isFinite(parsedMin) ? parsedMin : null;
    let upper = parsedMax !== null && Number.isFinite(parsedMax) ? parsedMax : null;
    if (lower !== null && upper !== null && lower > upper) {
      [lower, upper] = [upper, lower];
    }
    if (lower !== null) {
      list = list.filter((item) => Number(item.price) >= lower);
    }
    if (upper !== null) {
      list = list.filter((item) => Number(item.price) <= upper);
    }

    if (sortType === "low-high") {
      list.sort((a, b) => Number(a.price) - Number(b.price));
    } else if (sortType === "high-low") {
      list.sort((a, b) => Number(b.price) - Number(a.price));
    }

    setFilteredProducts(list);
  }, [products, showSearch, search, category, subCategory, minPrice, maxPrice, sortType]);

  useEffect(() => {
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const params = {};
        if (category.length > 0) params.category = category.join(",");
        if (subCategory.length > 0) params.subCategory = subCategory.join(",");
        if (showSearch && search.trim()) params.search = search.trim();
        if (minPrice !== "") params.minPrice = minPrice;
        if (maxPrice !== "") params.maxPrice = maxPrice;
        if (sortType && sortType !== "relevant") params.sort = sortType;

        const response = await axios.get(`${backendUrl}/api/product/list`, {
          params,
          signal: controller.signal,
        });

        if (response.data.success) {
          const backendItems = response.data.products || [];
          const totalCatalogCount =
            response.data.totalCatalogCount ?? backendItems.length;

          const hasAgriItems = backendItems.some(
            (item) =>
              item.category === "ফসল ও উদ্ভিদ" ||
              item.category === "কৃষি সরঞ্জাম" ||
              item.subCategory === "বীজ" ||
              (item.name && item.name.toLowerCase().includes("cucumber"))
          );

          if (totalCatalogCount > 0 && !hasAgriItems) {
            if (response.data.priceRange) {
              setCatalogBounds({
                min: Number(response.data.priceRange.min) || 0,
                max: Number(response.data.priceRange.max) || 0,
              });
            }
            setFilteredProducts(backendItems);
            return;
          }
        }

        // Fall back to client catalog if DB is empty or holds legacy agri items
        applyClientFallback();
      } catch (error) {
        if (error.name === "CanceledError" || error.code === "ERR_CANCELED") {
          return;
        }
        applyClientFallback();
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    backendUrl,
    category,
    subCategory,
    search,
    showSearch,
    minPrice,
    maxPrice,
    sortType,
    applyClientFallback,
  ]);

  const boundMin = catalogBounds.min;
  const boundMax = catalogBounds.max;
  const rangeSpan = Math.max(boundMax - boundMin, 1);

  const sliderMin = useMemo(() => {
    if (minPrice === "") return boundMin;
    const n = Number(minPrice);
    if (!Number.isFinite(n)) return boundMin;
    return Math.min(Math.max(n, boundMin), boundMax);
  }, [minPrice, boundMin, boundMax]);

  const sliderMax = useMemo(() => {
    if (maxPrice === "") return boundMax;
    const n = Number(maxPrice);
    if (!Number.isFinite(n)) return boundMax;
    return Math.max(Math.min(n, boundMax), boundMin);
  }, [maxPrice, boundMin, boundMax]);

  const minPercent =
    boundMax > boundMin ? ((Math.min(sliderMin, sliderMax) - boundMin) / rangeSpan) * 100 : 0;
  const maxPercent =
    boundMax > boundMin ? ((Math.max(sliderMin, sliderMax) - boundMin) / rangeSpan) * 100 : 100;

  const quickPresets = useMemo(() => {
    if (boundMax <= boundMin) return [];
    if (boundMax >= 2000) {
      return [
        { label: "Under 1,000", min: "", max: "1000" },
        { label: "1,000 – 2,500", min: "1000", max: "2500" },
        { label: "2,500 – 4,000", min: "2500", max: "4000" },
        { label: "4,000+", min: "4000", max: "" },
      ].filter((p) => {
        const pMin = p.min === "" ? 0 : Number(p.min);
        const pMax = p.max === "" ? Infinity : Number(p.max);
        return pMax >= boundMin && pMin <= boundMax;
      });
    }
    const mid = Math.round((boundMin + boundMax) / 2);
    if (mid <= boundMin || mid >= boundMax) return [];
    return [
      { label: `Up to ${mid}`, min: "", max: String(mid) },
      { label: `${mid}+`, min: String(mid), max: "" },
    ];
  }, [boundMin, boundMax]);

  const isPriceFiltered = minPrice !== "" || maxPrice !== "";
  const hasActiveFilters =
    category.length > 0 || subCategory.length > 0 || isPriceFiltered;

  const resetPriceFilter = () => {
    setMinPrice("");
    setMaxPrice("");
  };

  const clearAllFilters = () => {
    setCategory([]);
    setSubCategory([]);
    setMinPrice("");
    setMaxPrice("");
    setSortType("relevant");
  };

  const handleSliderMinChange = (e) => {
    const val = Number(e.target.value);
    const clamped = Math.min(val, sliderMax);
    setMinPrice(String(clamped));
  };

  const handleSliderMaxChange = (e) => {
    const val = Number(e.target.value);
    const clamped = Math.max(val, sliderMin);
    setMaxPrice(String(clamped));
  };

  return (
    <div className="flex flex-col sm:flex-row gap-6 sm:gap-10 pt-10 border-t border-gray-100">
      {/* Filter Sidebar */}
      <div className="sm:w-64 flex-shrink-0">
        <div className="flex items-center justify-between my-2">
          <button
            onClick={() => setShowFilter(!showFilter)}
            className="text-base font-semibold flex items-center cursor-pointer gap-2 uppercase tracking-wider text-gray-900"
          >
            FILTERS
            <img
              className={`h-3 sm:hidden transition-transform ${showFilter ? "rotate-90" : ""}`}
              src={assets.drop_down}
              alt=""
            />
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-[11px] font-semibold text-gray-500 hover:text-black underline cursor-pointer"
            >
              Reset All
            </button>
          )}
        </div>

        {/* CATEGORY FILTER */}
        <div
          className={`border border-gray-200 rounded-lg p-5 mt-4 bg-white ${
            showFilter ? "" : "hidden"
          } sm:block`}
        >
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-900">
            CATEGORIES
          </p>
          <div className="flex flex-col gap-2.5 text-gray-600 text-sm">
            {["Men", "Women", "Kids"].map((cat) => (
              <label key={cat} className="flex items-center gap-2 cursor-pointer hover:text-black">
                <input
                  className="w-4 h-4 accent-black rounded cursor-pointer"
                  type="checkbox"
                  value={cat}
                  checked={category.includes(cat)}
                  onChange={toggleCategory}
                />
                <span>{cat}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Subcategory / Type Filter */}
        <div
          className={`border border-gray-200 rounded-lg p-5 my-5 bg-white ${
            showFilter ? "" : "hidden"
          } sm:block`}
        >
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-900">
            TYPE
          </p>
          <div className="flex flex-col gap-2.5 text-gray-600 text-sm">
            {["Topwear", "Bottomwear", "Winterwear"].map((type) => (
              <label key={type} className="flex items-center gap-2 cursor-pointer hover:text-black">
                <input
                  className="w-4 h-4 accent-black rounded cursor-pointer"
                  type="checkbox"
                  value={type}
                  checked={subCategory.includes(type)}
                  onChange={toggleSubCategory}
                />
                <span>{type}</span>
              </label>
            ))}
          </div>
        </div>

        {/* PRICE RANGE FILTER */}
        <div
          className={`border border-gray-200 rounded-lg p-5 my-5 bg-white ${
            showFilter ? "" : "hidden"
          } sm:block`}
        >
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-900">
              PRICE RANGE
            </p>
            {isPriceFiltered && (
              <button
                type="button"
                onClick={resetPriceFilter}
                className="text-[11px] font-semibold text-gray-500 hover:text-black underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Live Selected Range Display */}
          <div className="flex items-center justify-between text-xs font-semibold text-gray-800 mb-4">
            <span>
              {currency}
              {(minPrice !== "" ? Number(minPrice) : boundMin).toLocaleString()}
            </span>
            <span className="text-gray-300">—</span>
            <span>
              {currency}
              {(maxPrice !== "" ? Number(maxPrice) : boundMax).toLocaleString()}
            </span>
          </div>

          {/* Dual-Thumb Range Slider */}
          {boundMax > boundMin && (
            <div className="relative h-5 flex items-center mb-4">
              <div className="w-full h-1.5 bg-gray-200 rounded-full relative">
                <div
                  className="absolute h-1.5 bg-black rounded-full"
                  style={{
                    left: `${minPercent}%`,
                    width: `${Math.max(maxPercent - minPercent, 0)}%`,
                  }}
                />
              </div>
              <input
                type="range"
                aria-label="Minimum price"
                min={boundMin}
                max={boundMax}
                value={sliderMin}
                onChange={handleSliderMinChange}
                className="price-range-slider absolute w-full h-1.5"
                style={{ zIndex: sliderMin > boundMax - rangeSpan * 0.1 ? 5 : 3 }}
              />
              <input
                type="range"
                aria-label="Maximum price"
                min={boundMin}
                max={boundMax}
                value={sliderMax}
                onChange={handleSliderMaxChange}
                className="price-range-slider absolute w-full h-1.5"
                style={{ zIndex: 4 }}
              />
            </div>
          )}

          {/* Exact Min / Max Inputs */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
                Min ({currency.trim()})
              </label>
              <input
                type="number"
                min="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder={String(boundMin)}
                className="w-full border border-gray-300 rounded-md px-2.5 py-1.5 text-xs text-gray-900 outline-none focus:border-black transition"
              />
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
                Max ({currency.trim()})
              </label>
              <input
                type="number"
                min="0"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder={String(boundMax)}
                className="w-full border border-gray-300 rounded-md px-2.5 py-1.5 text-xs text-gray-900 outline-none focus:border-black transition"
              />
            </div>
          </div>

          {/* Quick Range Presets */}
          {quickPresets.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-4 pt-3.5 border-t border-gray-100">
              {quickPresets.map((preset) => {
                const isActive =
                  minPrice === preset.min && maxPrice === preset.max;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      if (isActive) {
                        resetPriceFilter();
                      } else {
                        setMinPrice(preset.min);
                        setMaxPrice(preset.max);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                      isActive
                        ? "bg-black text-white border-black"
                        : "bg-gray-50 text-gray-600 border-gray-200 hover:border-gray-400 hover:text-black"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right side: Product Catalog */}
      <div className="flex-1">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div>
            <Title text1={"ALL"} text2={"COLLECTIONS"} />
            <p className="text-xs text-gray-400 mt-[-6px]">
              {loading
                ? "Filtering garments..."
                : `Showing ${filteredProducts.length} items`}
            </p>
          </div>

          {/* Product Sort */}
          <select
            value={sortType}
            onChange={(e) => setSortType(e.target.value)}
            className="border border-gray-300 rounded px-3 py-2 text-xs sm:text-sm text-gray-700 bg-white outline-none cursor-pointer"
          >
            <option value="relevant">Sort by: Relevant</option>
            <option value="low-high">Sort by: Price: Low to High</option>
            <option value="high-low">Sort by: Price: High to Low</option>
          </select>
        </div>

        {/* Map Products */}
        {loading && filteredProducts.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-gray-400">
            <div className="w-7 h-7 border-2 border-black border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-medium uppercase tracking-wider">Loading collection...</p>
          </div>
        ) : filteredProducts.length > 0 ? (
          <div
            className={`grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6 gap-y-8 transition-opacity ${
              loading ? "opacity-60" : "opacity-100"
            }`}
          >
            {filteredProducts.map((item, index) => (
              <ProductItem
                key={item._id || index}
                name={item.name}
                id={item._id}
                price={item.price}
                image={item.image}
              />
            ))}
          </div>
        ) : (
          <div className="py-20 text-center text-gray-400">
            <p className="text-base font-medium">No garments matched your selected filters.</p>
            <button
              onClick={clearAllFilters}
              className="mt-4 text-xs font-semibold underline text-black uppercase cursor-pointer"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Collection;
