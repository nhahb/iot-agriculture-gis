import { AlertTriangle, LoaderCircle } from "lucide-react";
import { Button } from "./button";

const ConfirmDialog = ({
  open,
  title = "Xác nhận thao tác",
  description = "Bạn có chắc chắn muốn thực hiện thao tác này không?",
  confirmLabel = "Xác nhận",
  cancelLabel = "Hủy",
  variant = "destructive",
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-scrim"
        onClick={!isLoading ? onCancel : undefined}
      />

      <div
        role="alertdialog"
        aria-modal="true"
        className="furrow-entry relative z-10 w-full max-w-md overflow-hidden text-ink"
      >
        <div className="border-b border-rule px-5 py-4">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-pill border ${
                variant === "destructive"
                  ? "border-error-rule bg-error-soft text-error"
                  : "border-warn-rule bg-warn-soft text-warn"
              }`}
            >
              <AlertTriangle className="size-4.5" />
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="font-display text-base font-semibold text-ink">
                {title}
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-ink-muted">
                {description}
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 bg-paper px-5 py-3.5">
          <Button
            type="button"
            variant="outline"
            disabled={isLoading}
            onClick={onCancel}
            className="furrow-key h-9 px-4 text-sm font-medium hover:bg-paper-3"
          >
            {cancelLabel}
          </Button>

          <Button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className={
              variant === "destructive"
                ? "h-9 rounded-pill bg-error px-4 text-sm font-medium text-error-ink hover:opacity-90"
                : "furrow-key-primary h-9 px-4 text-sm font-medium"
            }
          >
            {isLoading && (
              <LoaderCircle className="mr-1.5 size-4 motion-safe:animate-spin" />
            )}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
