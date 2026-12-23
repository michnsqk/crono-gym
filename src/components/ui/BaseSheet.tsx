/**
 * BaseSheet.tsx — Unified iOS 18 OLED sheet / dialog primitive.
 *
 * Centralizes backdrop blur, Escape dismissal, safe-area padding, drag handle,
 * 44x44 close touch target and strict `tokens.ts` surfaces across the app.
 */

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { GLASS, RADIUS, SCRIM, SURFACE, TEXT, TYPE, Z_INDEX } from "@/design/tokens";

export interface BaseSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  ariaLabel: string;
  variant?: "sheet" | "dialog";
  maxWidth?: number;
  zIndex?: number;
  children: ReactNode;
}

export function BaseSheet({
  open,
  onClose,
  title,
  subtitle,
  ariaLabel,
  variant = "sheet",
  maxWidth = 480,
  zIndex = Z_INDEX.modal,
  children,
}: BaseSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isDialog = variant === "dialog";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className={`fixed inset-0 flex justify-center p-3 sm:p-4 ${
        isDialog ? "items-center" : "items-end sm:items-center"
      }`}
      style={{
        zIndex,
        backgroundColor: SCRIM.modal,
        backdropFilter: GLASS.blurPlain12,
        WebkitBackdropFilter: GLASS.blurPlain12,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full overflow-y-auto rounded-3xl border p-4 shadow-2xl"
        style={{
          maxWidth,
          maxHeight: "88vh",
          backgroundColor: SURFACE.l1,
          borderColor: GLASS.borderStrong,
          borderRadius: RADIUS.sheet,
          boxShadow: GLASS.shadow,
          paddingBottom: "max(16px, env(safe-area-inset-bottom))",
        }}
      >
        {!isDialog && (
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
        )}
        {(title || subtitle) && (
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              {title && (
                <h3
                  className="m-0 truncate font-bold"
                  style={{ fontSize: TYPE.title2.size, color: TEXT.primary }}
                >
                  {title}
                </h3>
              )}
              {subtitle && (
                <p
                  className="mt-0.5 mb-0 truncate text-xs"
                  style={{ color: TEXT.secondary }}
                >
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Cerrar ${ariaLabel}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: SURFACE.l2,
                borderColor: GLASS.border,
                color: TEXT.secondary,
                cursor: "pointer",
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
