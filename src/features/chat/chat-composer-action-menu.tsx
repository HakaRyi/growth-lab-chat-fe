// Lucian UX/UI Prompt #460 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#460
"use client";

import { Paperclip, Plus } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import "./chat-composer-action-menu.css";

interface ActionOffset {
  x: string;
  y: string;
}

const ACTION_ANGLES_DEG = [-95, -40] as const;
const ACTION_RADIUS_PX = 64;

function buildActionOffsets(): ActionOffset[] {
  return ACTION_ANGLES_DEG.map((angleDeg) => {
    const angleRad = (angleDeg * Math.PI) / 180;
    return {
      x: `${(Math.cos(angleRad) * ACTION_RADIUS_PX).toFixed(1)}px`,
      y: `${(Math.sin(angleRad) * ACTION_RADIUS_PX).toFixed(1)}px`,
    };
  });
}

function prefersReducedMotion(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ChatComposerActionMenu({
  disabled,
  attachDisabled,
  gifPickerOpen,
  gifTriggerRef,
  onPickAttachment,
  onToggleGifPicker,
}: {
  disabled: boolean;
  attachDisabled: boolean;
  gifPickerOpen: boolean;
  gifTriggerRef: RefObject<HTMLButtonElement | null>;
  onPickAttachment: () => void;
  onToggleGifPicker: () => void;
}) {
  const { t } = useI18n();
  const rawReactId = useId();
  const safeIdPrefix = rawReactId.replace(/:/g, "");
  const gooFilterId = `u460-${safeIdPrefix}-goo`;
  const menuGroupId = `u460-${safeIdPrefix}-menu`;

  const actionOffsets = useMemo(() => buildActionOffsets(), []);

  const [isOpen, setIsOpen] = useState(false);
  const [gooFilterEnabled, setGooFilterEnabled] = useState(false);
  const [hoveredActionIndex, setHoveredActionIndex] = useState<number | null>(
    null,
  );

  const menuOpen = isOpen && !disabled;
  const isGooActive = gooFilterEnabled && !disabled;
  const activeHoveredIndex = menuOpen ? hoveredActionIndex : null;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const fabButtonRef = useRef<HTMLButtonElement | null>(null);
  const fabBlobRef = useRef<HTMLElement | null>(null);
  const blobElementRefs = useRef<Array<HTMLElement | null>>([]);
  const actionButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const gooTimerRef = useRef<number | null>(null);
  const closeAfterActionTimerRef = useRef<number | null>(null);

  const assignFabRefs = useCallback(
    (buttonElement: HTMLButtonElement | null) => {
      fabButtonRef.current = buttonElement;
      gifTriggerRef.current = buttonElement;
    },
    [gifTriggerRef],
  );

  const clearPendingTimers = useCallback(() => {
    if (gooTimerRef.current !== null) {
      window.clearTimeout(gooTimerRef.current);
      gooTimerRef.current = null;
    }
    if (closeAfterActionTimerRef.current !== null) {
      window.clearTimeout(closeAfterActionTimerRef.current);
      closeAfterActionTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearPendingTimers, [clearPendingTimers]);

  const animateFabSquish = useCallback((scaleFactor: number) => {
    const fabBlobElement = fabBlobRef.current;
    if (
      prefersReducedMotion() ||
      !fabBlobElement ||
      typeof fabBlobElement.animate !== "function"
    ) {
      return;
    }
    fabBlobElement.animate(
      [
        { transform: "scale(1)" },
        { transform: `scale(${scaleFactor})`, offset: 0.3 },
        { transform: "scale(1.06)", offset: 0.65 },
        { transform: "scale(1)" },
      ],
      { duration: 560, easing: "ease-out" },
    );
  }, []);

  const setMenuOpen = useCallback(
    (nextOpen: boolean, shouldRestoreFabFocus = false) => {
      if (nextOpen && disabled) return;
      if (nextOpen === menuOpen) return;

      if (gooTimerRef.current !== null) {
        window.clearTimeout(gooTimerRef.current);
        gooTimerRef.current = null;
      }

      if (nextOpen) {
        setGooFilterEnabled(true);
      } else {
        const delayMs = prefersReducedMotion() ? 0 : 900;
        gooTimerRef.current = window.setTimeout(() => {
          setGooFilterEnabled(false);
          gooTimerRef.current = null;
        }, delayMs);
      }

      setIsOpen(nextOpen);
      setHoveredActionIndex(null);
      animateFabSquish(nextOpen ? 0.86 : 0.9);

      if (!nextOpen && shouldRestoreFabFocus) {
        fabButtonRef.current?.focus({ preventScroll: true });
      }
    },
    [animateFabSquish, disabled, menuOpen],
  );

  useEffect(() => {
    if (!menuOpen) return;

    function handleDocumentPointerDown(event: PointerEvent) {
      const targetNode = event.target as Node | null;
      if (!targetNode) return;
      if (rootRef.current?.contains(targetNode)) return;
      setMenuOpen(false);
    }

    document.addEventListener("pointerdown", handleDocumentPointerDown);
    return () => {
      document.removeEventListener("pointerdown", handleDocumentPointerDown);
    };
  }, [menuOpen, setMenuOpen]);

  const handleActionSelect = useCallback(
    (actionIndex: number, onAction: () => void) => {
      if (!menuOpen) return;
      const actionButton = actionButtonRefs.current[actionIndex];
      const hadKeyboardFocus = document.activeElement === actionButton;
      const reducedMotion = prefersReducedMotion();
      const blobElement = blobElementRefs.current[actionIndex];
      const offset = actionOffsets[actionIndex];

      if (
        !reducedMotion &&
        blobElement &&
        offset &&
        typeof blobElement.animate === "function"
      ) {
        blobElement.animate(
          [
            { transform: `translate(${offset.x},${offset.y}) scale(1.1)` },
            { transform: `translate(${offset.x},${offset.y}) scale(1.28)` },
            { transform: `translate(${offset.x},${offset.y}) scale(1)` },
          ],
          { duration: 260, easing: "ease-out" },
        );
      }

      onAction();

      if (closeAfterActionTimerRef.current !== null) {
        window.clearTimeout(closeAfterActionTimerRef.current);
      }
      closeAfterActionTimerRef.current = window.setTimeout(
        () => {
          closeAfterActionTimerRef.current = null;
          setMenuOpen(false, hadKeyboardFocus);
        },
        reducedMotion ? 0 : 200,
      );
    },
    [actionOffsets, menuOpen, setMenuOpen],
  );

  const handleRootKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (!menuOpen) return;

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setMenuOpen(false, true);
        return;
      }

      if (/^Arrow(Left|Up|Right|Down)$/.test(event.key)) {
        event.preventDefault();
        const availableButtons = actionButtonRefs.current.filter(
          (button): button is HTMLButtonElement =>
            button !== null && !button.disabled,
        );
        if (availableButtons.length === 0) return;

        const currentIndex = availableButtons.indexOf(
          document.activeElement as HTMLButtonElement,
        );
        const step =
          event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
        const nextIndex =
          currentIndex < 0
            ? step > 0
              ? 0
              : availableButtons.length - 1
            : (currentIndex + step + availableButtons.length) %
              availableButtons.length;
        availableButtons[nextIndex]?.focus({ preventScroll: true });
      }
    },
    [menuOpen, setMenuOpen],
  );

  const handleRootBlur = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      if (!menuOpen) return;
      const nextFocusedNode = event.relatedTarget as Node | null;
      if (nextFocusedNode && !rootRef.current?.contains(nextFocusedNode)) {
        setMenuOpen(false);
      }
    },
    [menuOpen, setMenuOpen],
  );

  const isAttachButtonDisabled = disabled || attachDisabled;
  const isGifButtonDisabled = disabled;

  const getOffsetStyle = (
    index: number,
  ): CSSProperties & Record<string, string | number> => {
    const offset = actionOffsets[index];
    return {
      "--u460-i": index,
      "--u460-tx": menuOpen ? offset.x : "0px",
      "--u460-ty": menuOpen ? offset.y : "0px",
    };
  };

  return (
    <div
      ref={rootRef}
      className={menuOpen ? "ux u460 is-open" : "ux u460"}
      onKeyDown={handleRootKeyDown}
      onBlur={handleRootBlur}
    >
      <svg className="u460-defs" aria-hidden="true" focusable="false">
        <filter
          id={gooFilterId}
          className="u460-f"
          x="-30%"
          y="-30%"
          width="160%"
          height="160%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
          <feColorMatrix
            in="blur"
            type="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
            result="goo"
          />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </svg>

      <div className="u460-st">
        <div className="u460-sh" aria-hidden="true">
          <div
            className="u460-goo"
            style={isGooActive ? { filter: `url(#${gooFilterId})` } : undefined}
          >
            <i
              ref={(element) => {
                blobElementRefs.current[0] = element;
              }}
              className={[
                "u460-bb",
                activeHoveredIndex === 0 ? "is-hov" : "",
                isAttachButtonDisabled ? "is-disabled" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={getOffsetStyle(0)}
            />
            <i
              ref={(element) => {
                blobElementRefs.current[1] = element;
              }}
              className={[
                "u460-bb",
                activeHoveredIndex === 1 ? "is-hov" : "",
                isGifButtonDisabled ? "is-disabled" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={getOffsetStyle(1)}
            />
            <i
              ref={fabBlobRef}
              className={["u460-bb is-fab", disabled ? "is-disabled" : ""]
                .filter(Boolean)
                .join(" ")}
            />
          </div>
        </div>

        <button
          ref={assignFabRefs}
          type="button"
          disabled={disabled}
          className="u460-fab"
          title={t("chat.composer.openAttachMenu")}
          aria-label={t("chat.composer.openAttachMenu")}
          aria-expanded={menuOpen || gifPickerOpen}
          aria-controls={menuGroupId}
          aria-haspopup="true"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <Plus
            className="u460-fab-icon size-[18px]"
            strokeWidth={2.3}
            aria-hidden="true"
          />
        </button>

        <div
          id={menuGroupId}
          className="u460-ic"
          role="group"
          aria-label={t("chat.composer.attachMenuGroup")}
        >
          <button
            ref={(element) => {
              actionButtonRefs.current[0] = element;
            }}
            type="button"
            disabled={isAttachButtonDisabled}
            tabIndex={menuOpen && !isAttachButtonDisabled ? 0 : -1}
            className="u460-a"
            style={getOffsetStyle(0)}
            title={t("chat.attachments.pickFiles")}
            aria-label={t("chat.attachments.pickFiles")}
            onPointerEnter={() => {
              if (menuOpen) setHoveredActionIndex(0);
            }}
            onPointerLeave={() => {
              setHoveredActionIndex((current) =>
                current === 0 ? null : current,
              );
            }}
            onFocus={() => {
              if (menuOpen) setHoveredActionIndex(0);
            }}
            onBlur={() => {
              setHoveredActionIndex((current) =>
                current === 0 ? null : current,
              );
            }}
            onClick={() => handleActionSelect(0, onPickAttachment)}
          >
            <Paperclip className="size-[17px]" aria-hidden="true" />
          </button>

          <button
            ref={(element) => {
              actionButtonRefs.current[1] = element;
            }}
            type="button"
            disabled={isGifButtonDisabled}
            tabIndex={menuOpen && !isGifButtonDisabled ? 0 : -1}
            className="u460-a"
            style={getOffsetStyle(1)}
            title={t("chat.gif.openPicker")}
            aria-label={t("chat.gif.openPicker")}
            aria-expanded={gifPickerOpen}
            aria-haspopup="dialog"
            onPointerEnter={() => {
              if (menuOpen) setHoveredActionIndex(1);
            }}
            onPointerLeave={() => {
              setHoveredActionIndex((current) =>
                current === 1 ? null : current,
              );
            }}
            onFocus={() => {
              if (menuOpen) setHoveredActionIndex(1);
            }}
            onBlur={() => {
              setHoveredActionIndex((current) =>
                current === 1 ? null : current,
              );
            }}
            onClick={() => handleActionSelect(1, onToggleGifPicker)}
          >
            <span className="rounded border border-current px-1 py-px text-[10px] font-bold leading-none tracking-tight">
              GIF
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
