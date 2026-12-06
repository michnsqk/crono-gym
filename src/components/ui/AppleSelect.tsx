/**
 * AppleSelect.tsx — Apple HIG iOS 18 dark OLED selector replacing native `<select>`
 * dark-mode traps (white option backgrounds, unreadable contrast, cramped hit areas).
 */

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import { ACCENT, GLASS, SURFACE, TEXT, Z_INDEX } from "@/design/tokens";
import { hapticLight } from "@/lib/pwa/haptics";

export interface AppleSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface AppleSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: readonly AppleSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
  className?: string;
}

export function AppleSelect({
  value,
  onChange,
  options,
  placeholder = "Seleccionar…",
  disabled = false,
  ariaLabel,
  id,
  className = "",
}: AppleSelectProps) {
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const generatedId = useId();
  const triggerId = id ?? `apple-select-${generatedId}`;
  const listboxId = `${triggerId}-listbox`;

  const selectedOption = options.find((opt) => opt.value === value) ?? null;

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const toggleOpen = () => {
    if (disabled) return;
    hapticLight();
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const currentIdx = options.findIndex((o) => o.value === value && !o.disabled);
        setFocusedIndex(currentIdx >= 0 ? currentIdx : options.findIndex((o) => !o.disabled));
      }
      return next;
    });
  };

  const selectOption = (opt: AppleSelectOption) => {
    if (opt.disabled) return;
    hapticLight();
    onChange(opt.value);
    setOpen(false);
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || options.length === 0) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (!open) {
        const currentIdx = options.findIndex((o) => o.value === value && !o.disabled);
        setFocusedIndex(currentIdx >= 0 ? currentIdx : 0);
        setOpen(true);
        return;
      }
      let nextIdx = focusedIndex;
      for (let i = 0; i < options.length; i += 1) {
        nextIdx = (nextIdx + step + options.length) % options.length;
        if (!options[nextIdx]?.disabled) {
          setFocusedIndex(nextIdx);
          break;
        }
      }
    } else if (event.key === "Enter" && open && focusedIndex >= 0) {
      const opt = options[focusedIndex];
      if (opt && !opt.disabled) {
        event.preventDefault();
        selectOption(opt);
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <button
        id={triggerId}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={toggleOpen}
        onKeyDown={handleTriggerKeyDown}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm font-medium transition-transform duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        style={{
          backgroundColor: SURFACE.l2,
          borderColor: open ? ACCENT.border : GLASS.borderStrong,
          color: selectedOption ? TEXT.primary : TEXT.tertiary,
        }}
      >
        <span className="min-w-0 flex-1 truncate">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          style={{ color: TEXT.secondary }}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-labelledby={triggerId}
          aria-label={ariaLabel}
          className="absolute left-0 right-0 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border p-1 shadow-2xl"
          style={{
            zIndex: Z_INDEX.popover,
            backgroundColor: SURFACE.l1,
            borderColor: GLASS.borderStrong,
          }}
        >
          {options.map((opt, idx) => {
            const selected = opt.value === value;
            const highlighted = idx === focusedIndex;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={selected}
                aria-disabled={opt.disabled || undefined}
                onClick={() => selectOption(opt)}
                className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition-colors ${
                  opt.disabled ? "cursor-not-allowed opacity-40" : ""
                }`}
                style={{
                  backgroundColor: selected || highlighted ? SURFACE.l2 : "transparent",
                  color: selected ? TEXT.primary : TEXT.secondary,
                  fontWeight: selected ? 600 : 400,
                }}
              >
                <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                {selected && (
                  <Check
                    size={16}
                    aria-hidden="true"
                    className="shrink-0"
                    style={{ color: ACCENT.base }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
