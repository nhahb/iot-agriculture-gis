import { Search, X } from "lucide-react";

const FieldSearch = ({ value = "", onChange }) => {
  return (
    <div className="relative mt-3">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder="Tìm tên hoặc địa chỉ khu vực…"
        className="h-9 w-full rounded-pill border border-rule-strong bg-paper pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted transition-colors focus:border-ink"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange?.("")}
          aria-label="Xóa tìm kiếm"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-pill p-0.5 text-ink-muted transition-colors hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
};

export default FieldSearch;
