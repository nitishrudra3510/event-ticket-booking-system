import { useEffect, useRef } from "react";
import { Button } from "./ui/Button";
import { ErrorState } from "./Feedback";

interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  isDestructive?: boolean;
  isPending?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  isDestructive = false,
  isPending = false,
  error = null,
  onCancel,
  onConfirm
}: ConfirmDialogProps) {
  const cancelButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLElement>(null);

  useEffect(() => {
    cancelButton.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isPending) onCancel();
      if (event.key !== "Tab") return;

      const controls = dialog.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled])'
      );
      if (!controls?.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPending, onCancel]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-4">
      <section
        ref={dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-description"
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
      >
        <h2 id="confirm-title" className="text-xl font-bold text-slate-950">
          {title}
        </h2>
        <p id="confirm-description" className="mt-2 text-sm leading-6 text-slate-600">
          {description}
        </p>
        {error ? <div className="mt-4"><ErrorState message={error} /></div> : null}
        <div className="mt-6 flex justify-end gap-3">
          <Button
            ref={cancelButton}
            variant="secondary"
            type="button"
            disabled={isPending}
            onClick={onCancel}
          >
            Keep it
          </Button>
          <Button
            variant={isDestructive ? "danger" : "primary"}
            type="button"
            disabled={isPending}
            onClick={onConfirm}
          >
            {isPending ? "Please wait..." : confirmLabel}
          </Button>
        </div>
      </section>
    </div>
  );
}
