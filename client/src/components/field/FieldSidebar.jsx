import { useMemo, useState } from "react";
import { PanelRightClose, PanelRightOpen, MapPinned } from "lucide-react";
import maplibregl from "maplibre-gl";
import { area as calculateArea } from "@turf/area";
import { formatFieldArea } from "@/map/fieldLayers";

import FieldCard from "./FieldCard";
import FieldSearch from "./FieldSearch";

const parseGeometry = (geometry) => {
  if (!geometry) return null;
  if (typeof geometry === "string") {
    try {
      return JSON.parse(geometry);
    } catch {
      return null;
    }
  }
  return geometry;
};

const FieldSidebar = ({
  fields = [],
  mapRef,
  selectedFieldId,
  setSelectedField,
}) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredFields = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return fields;

    return fields.filter(
      (field) =>
        String(field.name || "")
          .toLowerCase()
          .includes(query) ||
        String(field.address || "")
          .toLowerCase()
          .includes(query)
    );
  }, [fields, searchQuery]);

  const flyToField = (field) => {
    const geometry = parseGeometry(field?.geometry);
    if (!geometry?.coordinates) return;

    const areaM2 =
      Number(field.area_m2) > 0
        ? Number(field.area_m2)
        : calculateArea({
            type: "Feature",
            geometry,
            properties: {},
          });

    setSelectedField({
      type: "Feature",
      geometry,
      properties: {
        id: field.id,
        name: field.name,
        address: field.address || "",
        area_m2: areaM2,
        areaM2,
        areaLabel: formatFieldArea(areaM2),
      },
    });

    if (!mapRef?.current) return;

    const coordinates = geometry.coordinates[0] || [];
    if (coordinates.length === 0) return;

    const bounds = new maplibregl.LngLatBounds();
    coordinates.forEach((coordinate) => {
      bounds.extend(coordinate);
    });

    mapRef.current.fitBounds(bounds, {
      padding: 60,
      duration: 1200,
      maxZoom: 16,
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsSidebarOpen((previous) => !previous)}
        className={`furrow-key absolute top-4 z-50 flex size-10 items-center justify-center text-ink transition-colors hover:bg-paper-3 ${
          isSidebarOpen ? "right-[21rem]" : "right-4"
        }`}
        aria-label={
          isSidebarOpen ? "Ẩn danh sách khu vực" : "Hiện danh sách khu vực"
        }
        title={
          isSidebarOpen ? "Ẩn danh sách khu vực" : "Hiện danh sách khu vực"
        }
      >
        {isSidebarOpen ? (
          <PanelRightClose className="size-4.5" />
        ) : (
          <PanelRightOpen className="size-4.5" />
        )}
      </button>

      <aside
        className={`furrow-entry absolute bottom-4 right-4 top-4 z-40 flex w-80 flex-col overflow-hidden transition-transform duration-300 ease-out ${
          isSidebarOpen
            ? "translate-x-0"
            : "translate-x-[calc(100%+1.5rem)]"
        }`}
      >
        <div className="border-b border-rule bg-paper-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPinned className="size-4 text-green" />
              <h2 className="font-display text-sm font-semibold text-ink">
                Danh sách khu vực
              </h2>
            </div>
            <span className="num rounded-pill bg-paper-3 px-2 py-0.5 text-xs font-medium text-ink-2">
              {filteredFields.length}
            </span>
          </div>

          <FieldSearch value={searchQuery} onChange={setSearchQuery} />
        </div>

        <div className="furrow-scroll flex flex-1 flex-col gap-2.5 overflow-y-auto bg-paper p-3.5">
          {filteredFields.length > 0 ? (
            filteredFields.map((field) => (
              <FieldCard
                key={field.id}
                field={field}
                isSelected={Number(selectedFieldId) === Number(field.id)}
                onClick={() => flyToField(field)}
              />
            ))
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <MapPinned className="mb-2 size-7 text-ink-muted" />
              <p className="text-xs font-medium text-ink-2">
                {fields.length === 0
                  ? "Chưa có khu vực canh tác nào"
                  : "Không tìm thấy khu vực phù hợp"}
              </p>
              {fields.length === 0 && (
                <p className="mt-1 text-xs text-ink-muted">
                  Dùng công cụ vẽ đa giác trên bản đồ để tạo khu vực mới.
                </p>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

export default FieldSidebar;
