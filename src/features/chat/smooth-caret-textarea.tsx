"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/src/lib/utils";

export interface CaretViewportPoint {
  x: number;
  y: number;
}

export interface SmoothCaretHandle {
  getCaretViewportPoint: () => CaretViewportPoint | null;
}

interface SmoothCaretTextareaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value"> {
  value: string;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  caretHandleRef?: RefObject<SmoothCaretHandle | null>;
}

export function SmoothCaretTextarea({
  value,
  disabled,
  className,
  textareaRef,
  caretHandleRef,
  onFocus,
  onBlur,
  onSelect,
  onKeyUp,
  onClick,
  onScroll,
  onCompositionEnd,
  ...rest
}: SmoothCaretTextareaProps) {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const beforeRef = useRef<HTMLSpanElement | null>(null);
  const markerRef = useRef<HTMLSpanElement | null>(null);
  const afterRef = useRef<HTMLSpanElement | null>(null);
  const caretElRef = useRef<HTMLSpanElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastCoordsRef = useRef<{ x: number; y: number; h: number }>({
    x: 0,
    y: 0,
    h: 20,
  });

  const [isFocused, setIsFocused] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);
  const [isScrollable, setIsScrollable] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const isLongOrScrolling = value.length > 400 || isScrollable;
  const showCustomCaret =
    isFocused && !hasSelection && !disabled && !reducedMotion && !isLongOrScrolling;

  const syncCaretPosition = useCallback(
    (markTyping = false) => {
      const textarea = internalRef.current;
      const mirror = mirrorRef.current;
      const before = beforeRef.current;
      const marker = markerRef.current;
      const after = afterRef.current;
      const caretEl = caretElRef.current;
      if (!textarea || !mirror || !before || !marker || !after || !caretEl) {
        return;
      }

      const start = textarea.selectionStart ?? value.length;
      const end = textarea.selectionEnd ?? start;
      const selecting = start !== end;
      setHasSelection(selecting);

      const scrollableNow = textarea.scrollHeight > textarea.clientHeight + 2;
      setIsScrollable(scrollableNow);

      if (selecting || disabled || reducedMotion || scrollableNow || value.length > 400) {
        caretEl.style.opacity = "0";
        return;
      }

      mirror.style.width = `${textarea.clientWidth}px`;
      const text = textarea.value;
      before.textContent = text.slice(0, start);
      after.textContent = text.slice(start);

      const x = Math.max(0, marker.offsetLeft - textarea.scrollLeft);
      const y = marker.offsetTop - textarea.scrollTop;
      const h = Math.max(16, marker.offsetHeight || 20);

      const prev = lastCoordsRef.current;
      const moved =
        Math.abs(prev.x - x) > 0.5 ||
        Math.abs(prev.y - y) > 0.5 ||
        Math.abs(prev.h - h) > 0.5;
      lastCoordsRef.current = { x, y, h };

      const withinViewport = y >= -4 && y <= textarea.clientHeight - 4;
      caretEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      caretEl.style.height = `${h}px`;
      caretEl.style.opacity = isFocused && withinViewport ? "" : "0";

      if (markTyping && moved && isFocused) {
        caretEl.dataset.typing = "true";
        if (typingTimerRef.current !== null) {
          window.clearTimeout(typingTimerRef.current);
        }
        typingTimerRef.current = window.setTimeout(() => {
          if (caretElRef.current) {
            caretElRef.current.dataset.typing = "false";
          }
          typingTimerRef.current = null;
        }, 400);
      } else if (!markTyping && typingTimerRef.current === null) {
        caretEl.dataset.typing = "false";
      }
    },
    [value, disabled, reducedMotion, isFocused],
  );

  useLayoutEffect(() => {
    syncCaretPosition(true);
  }, [value, syncCaretPosition]);

  useEffect(() => {
    const textarea = internalRef.current;
    if (!textarea || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      syncCaretPosition(false);
    });
    observer.observe(textarea);
    return () => {
      observer.disconnect();
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, [syncCaretPosition]);

  useImperativeHandle(
    caretHandleRef,
    () => ({
      getCaretViewportPoint: () => {
        const textarea = internalRef.current;
        if (!textarea) return null;
        const rect = textarea.getBoundingClientRect();
        const { x, y, h } = lastCoordsRef.current;
        return {
          x: rect.left + Math.min(Math.max(0, x), rect.width),
          y: rect.top + Math.min(Math.max(0, y + h / 2), rect.height),
        };
      },
    }),
    [],
  );

  const assignTextareaRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      internalRef.current = node;
      if (textareaRef) {
        textareaRef.current = node;
      }
    },
    [textareaRef],
  );

  return (
    <div className="relative w-full">
      <div
        ref={mirrorRef}
        aria-hidden="true"
        className={cn(
          className,
          "pointer-events-none invisible absolute left-0 top-0 overflow-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
        )}
      >
        <span ref={beforeRef} />
        <span ref={markerRef} className="inline-block w-0 align-baseline">
          &#8203;
        </span>
        <span ref={afterRef} />
      </div>

      <span
        ref={caretElRef}
        aria-hidden="true"
        data-typing="false"
        style={{ opacity: showCustomCaret ? undefined : 0 }}
        className={cn(
          "chat-smooth-caret pointer-events-none absolute left-0 top-0 z-10 w-[2px] rounded-full bg-brand",
          !showCustomCaret && "hidden",
        )}
      />

      <textarea
        {...rest}
        ref={assignTextareaRef}
        value={value}
        disabled={disabled}
        onFocus={(event) => {
          setIsFocused(true);
          requestAnimationFrame(() => syncCaretPosition(false));
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setIsFocused(false);
          onBlur?.(event);
        }}
        onSelect={(event) => {
          syncCaretPosition(true);
          onSelect?.(event);
        }}
        onKeyUp={(event) => {
          syncCaretPosition(true);
          onKeyUp?.(event);
        }}
        onClick={(event) => {
          syncCaretPosition(true);
          onClick?.(event);
        }}
        onScroll={(event) => {
          syncCaretPosition(false);
          onScroll?.(event);
        }}
        onCompositionEnd={(event) => {
          syncCaretPosition(true);
          onCompositionEnd?.(event);
        }}
        className={cn(
          className,
          "[overflow-wrap:anywhere]",
          showCustomCaret && "caret-transparent",
        )}
      />
    </div>
  );
}
