import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Eyebrow } from "./panel";

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  width?: "narrow" | "medium" | "wide";
};

const WIDTH: Record<NonNullable<ModalProps["width"]>, string> = {
  narrow: "max-w-xl",
  medium: "max-w-2xl",
  wide: "max-w-3xl",
};

export const Modal = ({
  open,
  onClose,
  title,
  children,
  width = "narrow",
}: ModalProps) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };

    dialog.addEventListener("cancel", handleCancel);
    return () => {
      dialog.removeEventListener("cancel", handleCancel);
    };
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-modal="true"
      className="backdrop:bg-ink/40 m-0 w-[calc(100%-1.5rem)] rounded-[26px] border border-ink/6 bg-white p-0 shadow-[0_30px_60px_color-mix(in_oklab,var(--color-ink)_12%,transparent)] open:animate-fade-in"
      onClick={(event) => {
        const dialogEl = dialogRef.current;
        if (!dialogEl) return;
        const rect = dialogEl.getBoundingClientRect();
        const clickedOutside =
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom;
        if (clickedOutside) {
          onClose();
        }
      }}
    >
      <div className={`mx-auto flex w-full flex-col gap-4 px-6 py-6 sm:px-7 sm:py-7 ${WIDTH[width]}`}>
        {title ? (
          <div className="flex flex-col gap-1">
            <Eyebrow>Payment</Eyebrow>
            <h2 className="font-display text-lg font-semibold text-ink">
              {title}
            </h2>
          </div>
        ) : null}
        <div className="flex flex-col gap-4">{children}</div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-ink/14 bg-white/70 px-5 font-display text-sm font-semibold text-ink/70 transition hover:border-forest/35 hover:bg-white active:scale-[.98]"
          >
            Close
          </button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
};
