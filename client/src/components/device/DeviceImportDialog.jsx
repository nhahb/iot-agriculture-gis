import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  LoaderCircle,
  MapPin,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import useAxiosPrivate from "@/hooks/useAxiosPrivate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const CSV_TEMPLATE = [
  "name,device_code,type,lat,lng,threshold,model,pump_flow_lpm,description",
  "Cảm biến khu A 01,unit10,sensor,21.028511,105.854165,30,ESP32-DevKit-V1,15,Đầu luống 1",
  "Cảm biến khu A 02,unit11,sensor,21.028720,105.854420,35,ESP32-DevKit-V1,15,Cuối luống 2",
].join("\n");

const parseCsvLine = (line, delimiter) => {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

const parseCsvText = (rawText) => {
  const cleaned = String(rawText || "")
    .replace(/^\uFEFF/, "")
    .trim();
  if (!cleaned) return [];

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const delimiter =
    headerLine.split(";").length > headerLine.split(",").length ? ";" : ",";
  const headers = parseCsvLine(headerLine, delimiter).map((h) =>
    h.toLowerCase().replace(/\s+/g, "_")
  );

  const devices = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i], delimiter);
    if (cols.every((c) => c === "")) continue;

    const row = {};
    headers.forEach((key, idx) => {
      row[key] = cols[idx] ?? "";
    });

    devices.push({
      name: row.name || row.ten || "",
      deviceCode: row.device_code || row.devicecode || row.ma_mqtt || "",
      type: row.type || row.loai || "sensor",
      lat: row.lat ?? row.latitude ?? row.vi_do ?? "",
      lng: row.lng ?? row.lon ?? row.longitude ?? row.kinh_do ?? "",
      threshold: row.threshold ?? row.nguong ?? "30",
      model: row.model || "",
      pumpFlowLpm: row.pump_flow_lpm || row.luu_luong || "",
      description: row.description || row.mo_ta || row.ghi_chu || "",
    });
  }

  return devices;
};

export default function DeviceImportDialog({ open, onClose, onImported }) {
  const axiosPrivate = useAxiosPrivate();
  const fileInputRef = useRef(null);

  const [csvText, setCsvText] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  if (!open) return null;

  const handleDownloadTemplate = () => {
    const blob = new Blob(["\uFEFF" + CSV_TEMPLATE], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mau-nhap-thiet-bi.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Đã tải file mẫu CSV");
  };

  const runPreviewCheck = async (textToParse) => {
    const parsed = parseCsvText(textToParse);
    if (parsed.length === 0) {
      toast.error(
        "File CSV không có dữ liệu hợp lệ (cần ít nhất 1 dòng tiêu đề và 1 dòng thiết bị)"
      );
      setPreview(null);
      return;
    }

    if (parsed.length > 50) {
      toast.error("Mỗi lần nhập tối đa 50 thiết bị");
      return;
    }

    try {
      setIsChecking(true);
      const res = await axiosPrivate.post("/device/batch", {
        devices: parsed,
        dryRun: true,
      });
      setPreview({
        ...res.data,
        parsedDevices: parsed,
      });
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể kiểm tra dữ liệu CSV"
      );
    } finally {
      setIsChecking(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || "");
      setCsvText(text);
      runPreviewCheck(text);
    };
    reader.readAsText(file, "utf-8");
  };

  const handleConfirmImport = async () => {
    if (!preview || preview.validCount === 0 || preview.quotaExceeded) return;

    const validIndexes = new Set(
      (preview.results || [])
        .filter((r) => r.valid)
        .map((r) => r.rowNumber - 1)
    );
    const validPayload = (preview.parsedDevices || []).filter((_, idx) =>
      validIndexes.has(idx)
    );

    try {
      setIsImporting(true);
      const res = await axiosPrivate.post("/device/batch", {
        devices: validPayload,
        dryRun: false,
      });
      toast.success(
        res.data?.message || `Đã nhập ${validPayload.length} thiết bị`
      );
      setCsvText("");
      setFileName("");
      setPreview(null);
      onImported?.();
      onClose?.();
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Nhập hàng loạt thiết bị thất bại"
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-card border border-ink bg-paper text-ink shadow-xl">
        {/* Header */}
        <header className="flex items-center justify-between gap-3 bg-ink px-5 py-3.5 text-paper-2">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-pill bg-signal text-signal-ink">
              <FileSpreadsheet className="size-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-paper-2">
                Nhập hàng loạt thiết bị (CSV)
              </h2>
              <p className="text-xs text-paper-3 opacity-85">
                Hệ thống tự động xác định khu vườn chứa từng thiết bị theo tọa độ
                GPS
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-pill p-1.5 text-paper-3 hover:bg-paper-2/15 hover:text-paper-2"
            aria-label="Đóng"
          >
            <X className="size-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Step 1: Upload or Download template */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-rule bg-paper-2 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="furrow-key-primary h-8 gap-1.5 px-3 text-xs font-medium"
              >
                <Upload className="size-3.5" />
                Chọn file CSV
              </Button>
              {fileName && (
                <span className="text-xs font-medium text-ink">{fileName}</span>
              )}
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDownloadTemplate}
              className="furrow-key h-8 gap-1.5 px-3 text-xs font-medium hover:bg-paper-3"
            >
              <Download className="size-3.5" />
              Tải file mẫu CSV
            </Button>
          </div>

          {/* Paste CSV manually */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-ink-2">
                Hoặc dán trực tiếp nội dung CSV (tối đa 50 dòng)
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isChecking || !csvText.trim()}
                onClick={() => runPreviewCheck(csvText)}
                className="furrow-key h-7 px-2.5 text-[11px] font-medium"
              >
                {isChecking ? (
                  <LoaderCircle className="mr-1 size-3 animate-spin" />
                ) : null}
                Kiểm tra & Xem trước
              </Button>
            </div>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="name,device_code,type,lat,lng,threshold,model,pump_flow_lpm,description"
              className="num w-full rounded-card border border-rule-strong bg-paper-2 p-3 text-xs text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
            />
          </div>

          {/* Preview Results Table */}
          {preview && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-rule bg-paper-2 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-green-rule bg-green-soft text-green"
                  >
                    Hợp lệ: {preview.validCount}
                  </Badge>
                  {preview.invalidCount > 0 && (
                    <Badge
                      variant="outline"
                      className="border-error-rule bg-error-soft text-error"
                    >
                      Lỗi: {preview.invalidCount}
                    </Badge>
                  )}
                </div>
                <span className="num text-ink-muted">
                  Hạn mức còn lại: {preview.remainingQuota}/{preview.maxDevices}{" "}
                  thiết bị
                </span>
              </div>

              {preview.quotaExceeded && (
                <div className="flex items-center gap-2 rounded-card border border-error-rule bg-error-soft p-3 text-xs text-error">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>
                    Số thiết bị hợp lệ ({preview.validCount}) vượt quá hạn mức
                    còn lại của tài khoản ({preview.remainingQuota}). Hãy giảm
                    bớt số dòng trong file CSV.
                  </span>
                </div>
              )}

              <div className="max-h-60 overflow-auto rounded-card border border-rule bg-paper-2">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-rule bg-paper-3 text-ink-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">#</th>
                      <th className="px-3 py-2 font-medium">Thiết bị</th>
                      <th className="px-3 py-2 font-medium">Tọa độ</th>
                      <th className="px-3 py-2 font-medium">
                        Vùng vườn / Trạng thái
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {(preview.results || []).map((row) => (
                      <tr key={row.rowNumber} className="hover:bg-paper-3/40">
                        <td className="num px-3 py-2 text-ink-muted">
                          {row.rowNumber}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-ink">
                            {row.name || "(Trống)"}
                          </div>
                          {row.deviceCode && (
                            <div className="num text-[11px] text-ink-muted">
                              {row.deviceCode}
                            </div>
                          )}
                        </td>
                        <td className="num whitespace-nowrap px-3 py-2 text-[11px] text-ink-2">
                          {row.geometry?.coordinates
                            ? `${Number(row.geometry.coordinates[1]).toFixed(5)}, ${Number(row.geometry.coordinates[0]).toFixed(5)}`
                            : "--"}
                        </td>
                        <td className="px-3 py-2">
                          {row.valid ? (
                            <span className="inline-flex items-center gap-1 font-medium text-green">
                              <CheckCircle2 className="size-3.5 shrink-0" />
                              <MapPin className="size-3 shrink-0" />
                              {row.fieldName}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-error">
                              <AlertCircle className="size-3.5 shrink-0" />
                              {row.error}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-end gap-2 border-t border-rule bg-paper-2 px-5 py-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isImporting}
            onClick={onClose}
            className="furrow-key h-9 px-4 text-xs font-medium"
          >
            Đóng
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={
              isImporting ||
              !preview ||
              preview.validCount === 0 ||
              preview.quotaExceeded
            }
            onClick={handleConfirmImport}
            className="furrow-key-primary h-9 px-4 text-xs font-medium"
          >
            {isImporting && (
              <LoaderCircle className="mr-1.5 size-3.5 animate-spin" />
            )}
            Xác nhận nhập{" "}
            {preview?.validCount ? `(${preview.validCount} thiết bị)` : ""}
          </Button>
        </footer>
      </div>
    </div>
  );
}
