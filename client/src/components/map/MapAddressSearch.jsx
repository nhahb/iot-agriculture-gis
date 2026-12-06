import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import {
  Search,
  MapPin,
  X,
  LoaderCircle,
  Crosshair,
  Navigation,
} from "lucide-react";
import { toast } from "sonner";

const COORD_REGEX = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;

const MapAddressSearch = ({ mapRef, onSelectAddress }) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [hasMarker, setHasMarker] = useState(false);

  const containerRef = useRef(null);
  const markerRef = useRef(null);
  const abortRef = useRef(null);

  const removeMarker = () => {
    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
    setHasMarker(false);
  };

  const placeMarkerAndFly = ({ lng, lat, label, zoom = 16 }) => {
    const map = mapRef?.current;
    if (!map) return;

    removeMarker();

    const marker = new maplibregl.Marker({ color: "#16a34a" })
      .setLngLat([lng, lat])
      .setPopup(
        new maplibregl.Popup({ offset: 24, closeButton: false }).setText(label)
      )
      .addTo(map);

    marker.togglePopup();
    markerRef.current = marker;
    setHasMarker(true);

    map.flyTo({
      center: [lng, lat],
      zoom,
      duration: 1200,
      essential: true,
    });

    if (onSelectAddress && label) {
      onSelectAddress(label);
    }
  };

  // Cleanup marker on unmount
  useEffect(() => {
    return () => {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const searchPlaces = async (rawText) => {
    const trimmed = rawText.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setIsOpen(false);
      return;
    }

    // Hỗ trợ nhập trực tiếp tọa độ: "lat, lng" (VD: 20.9731, 105.8744)
    const coordMatch = trimmed.match(COORD_REGEX);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lng = Number(coordMatch[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        setResults([
          {
            place_id: "coord-direct",
            display_name: `Tọa độ: ${lat.toFixed(6)}, ${lng.toFixed(6)}`,
            short_name: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
            lat,
            lon: lng,
            isCoord: true,
          },
        ]);
        setIsOpen(true);
        return;
      }
    }

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setIsSearching(true);
    try {
      const params = new URLSearchParams({
        q: trimmed,
        format: "json",
        addressdetails: "1",
        limit: "6",
        "accept-language": "vi",
        countrycodes: "vn",
      });

      let response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
        {
          signal: controller.signal,
          headers: {
            Accept: "application/json",
          },
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      let data = await response.json();

      // Nếu không có kết quả ở VN, thử tìm toàn cầu
      if (Array.isArray(data) && data.length === 0) {
        params.delete("countrycodes");
        response = await fetch(
          `https://nominatim.openstreetmap.org/search?${params.toString()}`,
          {
            signal: controller.signal,
            headers: { Accept: "application/json" },
          }
        );
        if (response.ok) {
          data = await response.json();
        }
      }

      if (Array.isArray(data)) {
        setResults(data);
        setIsOpen(true);
      }
    } catch (err) {
      if (err.name === "AbortError") return;
      console.error("Address search error:", err);
      toast.error("Không thể tìm kiếm địa chỉ lúc này");
    } finally {
      setIsSearching(false);
    }
  };

  // Debounce search as user types
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setIsOpen(false);
      return;
    }

    const timer = setTimeout(() => {
      searchPlaces(trimmed);
    }, 400);

    return () => clearTimeout(timer);
  }, [query]);

  const handleSelectResult = (item) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const label = item.display_name || `${lat}, ${lng}`;
    setQuery(label);
    setIsOpen(false);

    placeMarkerAndFly({
      lng,
      lat,
      label,
      zoom: item.isCoord ? 17 : 16,
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (results.length > 0) {
      handleSelectResult(results[0]);
    } else if (query.trim().length >= 2) {
      searchPlaces(query);
    }
  };

  const handleMyLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Trình duyệt không hỗ trợ định vị GPS");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const label = `Vị trí hiện tại (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`;
        setQuery(label);
        setIsOpen(false);
        placeMarkerAndFly({
          lng: longitude,
          lat: latitude,
          label,
          zoom: 17,
        });
        setIsLocating(false);
      },
      (error) => {
        console.error("Geolocation error:", error);
        toast.error("Không lấy được vị trí hiện tại (hãy cấp quyền vị trí)");
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleClear = () => {
    setQuery("");
    setResults([]);
    setIsOpen(false);
    removeMarker();
  };

  return (
    <div
      ref={containerRef}
      className="pointer-events-auto absolute left-14 right-16 top-3 z-30 sm:left-1/2 sm:right-auto sm:top-4 sm:w-full sm:max-w-md sm:-translate-x-1/2"
    >
      <form
        onSubmit={handleSubmit}
        className="furrow-entry flex items-center gap-1.5 rounded-pill border border-rule-strong bg-paper/95 px-2.5 py-1.5 shadow-md backdrop-blur sm:px-3"
      >
        {isSearching ? (
          <LoaderCircle className="size-4 shrink-0 animate-spin text-signal" />
        ) : (
          <Search className="size-4 shrink-0 text-ink-muted" />
        )}

        <input
          type="text"
          value={query}
          onFocus={() => {
            if (results.length > 0) setIsOpen(true);
          }}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm địa chỉ hoặc tọa độ…"
          className="h-7 min-w-0 flex-1 bg-transparent text-xs text-ink placeholder:text-ink-muted focus:outline-none sm:text-sm"
        />

        {(query || hasMarker) && (
          <button
            type="button"
            title="Xóa tìm kiếm và ghim"
            onClick={handleClear}
            className="rounded-pill p-1 text-ink-muted transition-colors hover:bg-paper-3 hover:text-ink"
          >
            <X className="size-3.5" />
          </button>
        )}

        <span className="h-4 w-px bg-rule" />

        <button
          type="button"
          title="Đi đến vị trí hiện tại của tôi"
          disabled={isLocating}
          onClick={handleMyLocation}
          className="flex items-center gap-1 rounded-pill px-2 py-1 text-xs font-medium text-ink-2 transition-colors hover:bg-paper-3 hover:text-ink disabled:opacity-50"
        >
          {isLocating ? (
            <LoaderCircle className="size-3.5 animate-spin text-signal" />
          ) : (
            <Crosshair className="size-3.5 text-signal" />
          )}
          <span className="hidden sm:inline">Vị trí</span>
        </button>
      </form>

      {isOpen && (
        <div className="furrow-entry mt-1.5 max-h-72 overflow-y-auto rounded-card border border-rule-strong bg-paper/98 py-1 shadow-lg backdrop-blur">
          {results.length === 0 ? (
            <div className="px-3.5 py-3 text-center text-xs text-ink-muted">
              Không tìm thấy địa chỉ phù hợp. Thử nhập tên xã/huyện/tỉnh hoặc
              tọa độ <span className="font-mono">lat, lng</span>.
            </div>
          ) : (
            <ul className="divide-y divide-rule">
              {results.map((item) => {
                const parts = String(item.display_name || "").split(",");
                const primary = parts[0] || item.display_name;
                const secondary = parts.slice(1).join(",").trim();

                return (
                  <li key={item.place_id}>
                    <button
                      type="button"
                      onClick={() => handleSelectResult(item)}
                      className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-paper-3"
                    >
                      {item.isCoord ? (
                        <Navigation className="mt-0.5 size-4 shrink-0 text-water" />
                      ) : (
                        <MapPin className="mt-0.5 size-4 shrink-0 text-signal" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink">
                          {primary}
                        </p>
                        {secondary && (
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">
                            {secondary}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export default MapAddressSearch;
