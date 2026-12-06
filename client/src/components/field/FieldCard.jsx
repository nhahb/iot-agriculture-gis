import { area as calculateArea } from "@turf/area";
import { MapPin, Ruler } from "lucide-react";
import { formatFieldArea } from "@/map/fieldLayers";

const getFieldAreaLabel = (field) => {
  if (Number(field?.area_m2) > 0) {
    return formatFieldArea(field.area_m2);
  }

  try {
    const geometry =
      typeof field.geometry === "string"
        ? JSON.parse(field.geometry)
        : field.geometry;
    if (geometry) {
      const computed = calculateArea({
        type: "Feature",
        geometry,
        properties: {},
      });
      return formatFieldArea(computed);
    }
  } catch {
    // ignore parse error
  }

  return "Chưa tính diện tích";
};

const FieldCard = ({ field, isSelected = false, onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group w-full rounded-card border p-3.5 text-left transition-colors ${
        isSelected
          ? "border-ink bg-signal-soft text-ink"
          : "border-rule bg-paper-2 text-ink hover:border-rule-strong hover:bg-paper-3"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="truncate font-display text-sm font-semibold text-ink">
          {field.name}
        </h3>

        <span
          className={`num shrink-0 rounded-pill px-1.5 py-0.5 text-xs font-medium ${
            isSelected
              ? "bg-signal text-signal-ink"
              : "bg-paper-3 text-ink-muted"
          }`}
        >
          #{field.id}
        </span>
      </div>

      <div className="mt-2.5 space-y-1.5 border-t border-rule pt-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 text-ink-muted">
            <MapPin className="size-3" />
            Địa chỉ
          </span>
          <span className="max-w-[165px] truncate font-medium text-ink-2">
            {field.address || "Chưa cập nhật"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 text-ink-muted">
            <Ruler className="size-3" />
            Diện tích
          </span>
          <span className="num font-medium text-green">
            {getFieldAreaLabel(field)}
          </span>
        </div>
      </div>
    </button>
  );
};

export default FieldCard;
