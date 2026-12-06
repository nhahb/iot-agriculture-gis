import { useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Check, LoaderCircle, Pencil, X } from "lucide-react";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { fieldSchema, validateWithSchema } from "@/lib/validations";

const FieldEditDialog = ({
  drawRef,
  editingFeature,
  setEditingFeature,
  updateField,
  fieldName,
  setFieldName,
  fieldAddress,
  setFieldAddress,
}) => {
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!editingFeature) return null;

  const handleSaveEdit = async (e) => {
    e?.preventDefault();
    if (isSubmitting) return;

    const validation = validateWithSchema(fieldSchema, {
      name: fieldName,
      address: fieldAddress,
    });

    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    const feature = drawRef.current?.get(editingFeature.drawFeatureId);
    if (!feature?.geometry) {
      toast.error("Không tìm thấy hình dạng khu vực trên bản đồ");
      return;
    }

    try {
      setIsSubmitting(true);
      setErrors({});

      await updateField(editingFeature.fieldId, {
        name: validation.data.name,
        geometry: feature.geometry,
        address: validation.data.address || "",
      });

      drawRef.current?.delete(editingFeature.drawFeatureId);
      setEditingFeature(null);
      setFieldName("");
      setFieldAddress("");
      toast.success("Cập nhật khu vực thành công");
    } catch (err) {
      console.error(err);
      toast.error("Cập nhật khu vực thất bại");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelEdit = () => {
    if (isSubmitting) return;
    drawRef.current?.delete(editingFeature.drawFeatureId);
    setEditingFeature(null);
    setFieldAddress("");
    setFieldName("");
    setErrors({});
  };

  return (
    <div className="pointer-events-auto absolute left-1/2 top-4 z-50 w-full max-w-lg -translate-x-1/2 px-4">
      <form
        onSubmit={handleSaveEdit}
        className="furrow-entry p-4 text-ink"
      >
        <div className="mb-3 flex items-center gap-2.5 border-b border-rule pb-3">
          <div className="flex size-8 items-center justify-center rounded-pill border border-warn-rule bg-warn-soft text-warn">
            <Pencil className="size-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-ink">
              Chỉnh sửa khu vực canh tác
            </h3>
            <p className="text-xs text-ink-muted">
              Kéo các đỉnh đa giác trên bản đồ hoặc đổi tên và địa chỉ
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <Input
              type="text"
              value={fieldName}
              disabled={isSubmitting}
              onChange={(e) => {
                setFieldName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: "" }));
              }}
              placeholder="Tên khu vực"
              className={`h-9 rounded-pill bg-paper text-xs text-ink placeholder:text-ink-muted ${
                errors.name ? "border-error" : "border-rule-strong"
              }`}
            />
            {errors.name && (
              <p className="flex items-center gap-1 text-xs text-error">
                <AlertCircle className="size-3" />
                {errors.name}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <Input
              type="text"
              value={fieldAddress}
              disabled={isSubmitting}
              onChange={(e) => setFieldAddress(e.target.value)}
              placeholder="Địa chỉ"
              className="h-9 rounded-pill border-rule-strong bg-paper text-xs text-ink placeholder:text-ink-muted"
            />
          </div>
        </div>

        <div className="mt-3 flex justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isSubmitting}
            onClick={handleCancelEdit}
            className="furrow-key h-8 px-3 text-xs font-medium hover:bg-paper-3"
          >
            <X className="mr-1 size-3.5" />
            Hủy
          </Button>

          <Button
            type="submit"
            size="sm"
            disabled={isSubmitting}
            className="furrow-key-primary h-8 px-3 text-xs font-medium"
          >
            {isSubmitting ? (
              <LoaderCircle className="mr-1.5 size-3.5 motion-safe:animate-spin" />
            ) : (
              <Check className="mr-1.5 size-3.5" />
            )}
            Lưu thay đổi
          </Button>
        </div>
      </form>
    </div>
  );
};

export default FieldEditDialog;
