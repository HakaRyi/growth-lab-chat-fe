// Lucian UX/UI Prompt #477 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#477
"use client";

import {
  Clock,
  Coffee,
  Globe,
  Hand,
  Heart,
  Search,
  Smile,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { cn } from "@/src/lib/utils";
import "./chat-reaction-picker.css";

interface ReactionCatalogItem {
  emoji: string;
  categoryIndex: number;
  keywords: string;
}

const RECENT_REACTIONS_STORAGE_KEY = "go.chat.recentReactions.v1";
const DEFAULT_RECENT_REACTIONS = ["👍", "😂", "❤️", "🎉", "🙏", "🔥", "😍"];
const MAX_RECENT_REACTIONS = 7;

const LEGACY_REACTION_TO_EMOJI: Record<string, string> = {
  LIKE: "👍",
  HEART: "❤️",
  LAUGH: "😂",
  WOW: "😮",
  SAD: "😢",
  ANGRY: "😡",
};

const CATEGORY_LABEL_KEYS = [
  "chat.reaction.category.smileys",
  "chat.reaction.category.gestures",
  "chat.reaction.category.hearts",
  "chat.reaction.category.food",
  "chat.reaction.category.activity",
] as const;

const RAW_EMOJI_ROWS = [
  "😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😎 🤩 🥳 🤔 😮 😢 😭 😴 😡",
  "👍 👎 👏 🙌 🙏 👋 🤝 ✌️ 🤞 🤟 👌 🤙 👊 ✊ 💪 🤲 👀 🙋 🙆 🙅 🤷 🤦 💁 🙇",
  "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💖 💕 💞 💔 💯 ✨ 🔥 ⭐ 🌟 💫 ✅ ❗ ❓ 💤 🎵 💬",
  "🍎 🍓 🍑 🍉 🍋 🥑 🍕 🍔 🍟 🌮 🍣 🍜 🍙 🍗 🥟 🍰 🍩 🍪 🍫 🍦 ☕ 🧋 🍺 🥂",
  "🎉 🎊 🎁 🎂 🎈 🏆 🥇 ⚽ 🏀 ⚾ 🎾 🎮 🎧 🎨 📷 🎬 📚 💻 ✈️ 🚗 🏖️ ⛺ 🌙 ☀️",
] as const;

const RAW_KEYWORD_ROWS = [
  "grin smile cuoi|smile big cuoi|happy smile vui|beam cuoi|laugh cuoi|sweat phew tho|joy tears laugh cuoi|rofl laugh cuoi|blush smile do mat|angel halo thien than|slight smile mim cuoi|wink nhay mat|heart eyes love yeu|love hearts yeu|kiss hon|yum tasty ngon|cool sunglasses ngau|star struck mat sao|party celebrate an mung|thinking hmm suy nghi|wow surprised ngac nhien|sad tear buon|sob cry khoc|sleepy sleep buon ngu|angry mad phan no tuc",
  "thumbs up like thich|thumbs down dislike khong thich|clap applause vo tay|raise hands hooray hoan ho|pray thanks please cam on|wave hello xin chao|handshake bat tay|victory peace hoa binh|fingers crossed luck may man|love you yeu|ok fine duoc|call me goi|fist bump nam dam|fist cheer co len|muscle strong manh|open hands mo tay|eyes look nhin|raise hand gio tay|ok gesture yes dong y|no gesture khong|shrug nhun vai|facepalm bo tay|info desk ho tro|bow sorry cui chao",
  "red heart love yeu thich tim|orange heart tim cam|yellow heart tim vang|green heart tim xanh|blue heart tim xanh|purple heart tim tim|black heart tim den|white heart tim trang|sparkling heart tim lap lanh|two hearts hai tim|revolving hearts tim|broken heart tan vo|hundred perfect 100 diem|sparkles shine lap lanh|fire lit lua chay|star ngoi sao|glowing star sao sang|dizzy star sao|check done xong ok|exclamation important quan trong|question hoi cham|zzz sleep ngu|music note song nhac|speech bubble chat nhan tin",
  "apple tao|strawberry dau tay|peach dao|watermelon dua hau|lemon chanh|avocado bo|pizza banh|burger banh|fries khoai tay|taco banh|sushi nhat|ramen noodles mi|rice ball com nam|chicken ga|dumpling banh bao|cake banh kem|donut banh|cookie banh quy|chocolate so co la|ice cream kem|coffee ca phe|bubble tea boba tra sua|beer bia|cheers toast nang ly",
  "party popper celebrate phao chuc mung|confetti le hoi|gift present qua tang|birthday cake sinh nhat|balloon bong bay|trophy win cup chien thang|gold medal first huy chuong|soccer bong da|basketball bong ro|baseball bong chay|tennis quan vot|game choi game|music headphones tai nghe|art paint ve tranh|photo camera may anh|movie film phim|books study sach hoc|laptop work may tinh|plane travel may bay|car xe hoi|beach vacation bien|camping cam trai|moon night mat trang|sun sunny mat troi",
] as const;

const REACTION_CATALOG: ReactionCatalogItem[] = RAW_EMOJI_ROWS.flatMap(
  (emojiRow, categoryIndex) => {
    const keywordEntries = RAW_KEYWORD_ROWS[categoryIndex].split("|");
    return emojiRow.split(" ").map((emoji, itemIndex) => ({
      emoji,
      categoryIndex,
      keywords: keywordEntries[itemIndex] ?? "",
    }));
  },
);

export function normalizeMessageReactionEmoji(
  rawReaction: string | null | undefined,
): string | null {
  if (!rawReaction) return null;
  const trimmedReaction = rawReaction.trim();
  if (!trimmedReaction) return null;
  return (
    LEGACY_REACTION_TO_EMOJI[trimmedReaction.toUpperCase()] ?? trimmedReaction
  );
}

function readRecentReactions(): string[] {
  if (typeof window === "undefined") {
    return DEFAULT_RECENT_REACTIONS;
  }
  try {
    const savedValue = window.localStorage.getItem(RECENT_REACTIONS_STORAGE_KEY);
    if (!savedValue) return DEFAULT_RECENT_REACTIONS;
    const parsed = JSON.parse(savedValue) as unknown;
    if (!Array.isArray(parsed)) return DEFAULT_RECENT_REACTIONS;
    const validEmojis = parsed
      .filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
      .slice(0, MAX_RECENT_REACTIONS);
    return validEmojis.length > 0 ? validEmojis : DEFAULT_RECENT_REACTIONS;
  } catch {
    return DEFAULT_RECENT_REACTIONS;
  }
}

function saveRecentReaction(emoji: string): string[] {
  const currentList = readRecentReactions();
  const nextList = [
    emoji,
    ...currentList.filter((existing) => existing !== emoji),
  ].slice(0, MAX_RECENT_REACTIONS);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        RECENT_REACTIONS_STORAGE_KEY,
        JSON.stringify(nextList),
      );
    } catch {
      // Ignore storage quota or private-mode restriction
    }
  }
  return nextList;
}

export function launchReactionFlyAnimation(
  emoji: string,
  sourceElement: HTMLElement | null,
  targetElement: HTMLElement | null,
  align: "left" | "right" = "left",
): void {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    !sourceElement ||
    !targetElement ||
    typeof document.body.animate !== "function"
  ) {
    return;
  }
  if (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  const sourceRect = sourceElement.getBoundingClientRect();
  const targetRect = targetElement.getBoundingClientRect();
  if (sourceRect.width === 0) {
    return;
  }

  const flyingEmoji = document.createElement("span");
  flyingEmoji.className = "u477-fly";
  flyingEmoji.textContent = emoji;
  flyingEmoji.setAttribute("aria-hidden", "true");
  flyingEmoji.style.left = `${sourceRect.left}px`;
  flyingEmoji.style.top = `${sourceRect.top}px`;
  document.body.appendChild(flyingEmoji);

  const horizontalOffset = Math.min(Math.max(targetRect.width / 2, 16), 24);
  const targetCenterX =
    align === "right"
      ? targetRect.right - horizontalOffset
      : targetRect.left + horizontalOffset;
  const targetCenterY = targetRect.top + targetRect.height / 2;

  const deltaX = targetCenterX - (sourceRect.left + sourceRect.width / 2);
  const deltaY = targetCenterY - (sourceRect.top + sourceRect.height / 2);

  const animation = flyingEmoji.animate(
    [
      { transform: "translate(0, 0) scale(1.4)" },
      {
        transform: `translate(${deltaX * 0.35}px, ${deltaY * 0.45 - 46}px) scale(1.7) rotate(-12deg)`,
        offset: 0.45,
      },
      {
        transform: `translate(${deltaX}px, ${deltaY}px) scale(0.85) rotate(0deg)`,
      },
    ],
    {
      duration: 640,
      easing: "cubic-bezier(.4,.1,.3,1)",
      fill: "forwards",
    },
  );

  const cleanupFlyNode = () => {
    flyingEmoji.remove();
  };
  animation.onfinish = cleanupFlyNode;
  animation.oncancel = cleanupFlyNode;
}

export function findReactionAnimationTarget(
  messageId: string,
): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const escapedId =
    typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(messageId)
      : messageId;
  return (
    document.querySelector<HTMLElement>(
      `[data-reaction-bar-for="${escapedId}"]`,
    ) ??
    document.querySelector<HTMLElement>(
      `[data-message-reaction-anchor="${escapedId}"]`,
    )
  );
}

export function ChatReactionPicker({
  messageId,
  align,
  selectedReaction,
  onSelect,
  onClose,
}: {
  messageId: string;
  align: "left" | "right";
  selectedReaction?: string | null;
  onSelect: (emoji: string, sourceElement: HTMLElement) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const searchInputId = useId();
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const gridCellRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategoryIndex, setActiveCategoryIndex] = useState(0);
  const [gridAnimateKey, setGridAnimateKey] = useState(0);
  const [recentReactions, setRecentReactions] = useState<string[]>(() =>
    readRecentReactions(),
  );
  const [announcement, setAnnouncement] = useState("");

  const normalizedSelected = normalizeMessageReactionEmoji(selectedReaction);
  const trimmedSearch = searchQuery.trim().toLowerCase();
  const isSearching = trimmedSearch.length > 0;

  useLayoutEffect(() => {
    const pickerElement = pickerRef.current;
    if (!pickerElement || typeof document === "undefined") return;

    const updateFloatingPosition = () => {
      const escapedId =
        typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(messageId)
          : messageId;
      const triggerButton = document.querySelector<HTMLElement>(
        `[data-reaction-trigger-for="${escapedId}"]`,
      );
      if (!triggerButton) return;

      const triggerRect = triggerButton.getBoundingClientRect();
      const pickerRect = pickerElement.getBoundingClientRect();
      const pickerWidth = pickerRect.width || 288;
      const pickerHeight = pickerRect.height || 242;
      const margin = 8;
      const viewportPadding = 12;

      const spaceAbove = triggerRect.top - viewportPadding;
      const spaceBelow = window.innerHeight - triggerRect.bottom - viewportPadding;

      let top: number;
      if (spaceAbove >= pickerHeight + margin || spaceAbove >= spaceBelow) {
        top = Math.max(viewportPadding, triggerRect.top - pickerHeight - margin);
      } else {
        top = Math.min(
          window.innerHeight - pickerHeight - viewportPadding,
          triggerRect.bottom + margin,
        );
      }

      const rawLeft =
        align === "right" ? triggerRect.right - pickerWidth : triggerRect.left;
      const maxLeft = Math.max(
        viewportPadding,
        window.innerWidth - pickerWidth - viewportPadding,
      );
      const left = Math.min(Math.max(viewportPadding, rawLeft), maxLeft);

      pickerElement.style.top = `${Math.round(top)}px`;
      pickerElement.style.left = `${Math.round(left)}px`;
      pickerElement.style.visibility = "visible";
    };

    updateFloatingPosition();
    window.addEventListener("resize", updateFloatingPosition);
    window.addEventListener("scroll", updateFloatingPosition, true);
    return () => {
      window.removeEventListener("resize", updateFloatingPosition);
      window.removeEventListener("scroll", updateFloatingPosition, true);
    };
  }, [align, messageId]);

  useEffect(() => {
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
    return () => {
      window.clearTimeout(focusTimer);
    };
  }, []);

  const visibleItems = useMemo(() => {
    if (!isSearching) {
      return REACTION_CATALOG.filter(
        (item) => item.categoryIndex === activeCategoryIndex,
      );
    }
    return REACTION_CATALOG.filter((item) => {
      const categoryLabel = t(
        CATEGORY_LABEL_KEYS[item.categoryIndex],
      ).toLowerCase();
      return (
        item.emoji.includes(trimmedSearch) ||
        item.keywords.toLowerCase().includes(trimmedSearch) ||
        categoryLabel.includes(trimmedSearch)
      );
    });
  }, [activeCategoryIndex, isSearching, t, trimmedSearch]);

  const handleSelectEmoji = useCallback(
    (emoji: string, sourceElement: HTMLElement) => {
      const updatedRecents = saveRecentReaction(emoji);
      setRecentReactions(updatedRecents);
      setAnnouncement(`${emoji} ${t("chat.reaction.addedAnnouncement")}`);
      onSelect(emoji, sourceElement);
    },
    [onSelect, t],
  );

  const handleCategoryChange = useCallback((nextIndex: number) => {
    setSearchQuery("");
    setActiveCategoryIndex(nextIndex);
    setGridAnimateKey((previous) => previous + 1);
  }, []);

  const handleTabKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const delta =
        event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (delta === 0) return;
      event.preventDefault();
      const nextIndex =
        (activeCategoryIndex + delta + CATEGORY_LABEL_KEYS.length) %
        CATEGORY_LABEL_KEYS.length;
      handleCategoryChange(nextIndex);
      tabButtonRefs.current[nextIndex]?.focus();
    },
    [activeCategoryIndex, handleCategoryChange],
  );

  const handleSearchKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (
        event.key === "ArrowDown" ||
        (event.key === "Enter" && !event.nativeEvent.isComposing)
      ) {
        const firstGridButton = gridCellRefs.current[0];
        if (!firstGridButton) return;
        event.preventDefault();
        if (event.key === "Enter" && visibleItems[0]) {
          handleSelectEmoji(visibleItems[0].emoji, firstGridButton);
        } else {
          firstGridButton.focus();
        }
      }
    },
    [handleSelectEmoji, onClose, visibleItems],
  );

  const handleGridKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      const activeButtons = gridCellRefs.current.slice(0, visibleItems.length);
      const currentIndex = activeButtons.indexOf(
        document.activeElement as HTMLButtonElement,
      );
      if (currentIndex < 0) return;

      const nextIndexMap: Record<string, number> = {
        ArrowRight: currentIndex + 1,
        ArrowLeft: currentIndex - 1,
        ArrowDown: currentIndex + 8,
        ArrowUp: currentIndex - 8,
        Home: 0,
        End: activeButtons.length - 1,
      };

      const targetIndex = nextIndexMap[event.key];
      if (targetIndex === undefined) return;
      event.preventDefault();

      if (targetIndex < 0 && event.key === "ArrowUp") {
        tabButtonRefs.current[activeCategoryIndex]?.focus();
        return;
      }

      const clampedIndex = Math.max(
        0,
        Math.min(activeButtons.length - 1, targetIndex),
      );
      activeButtons[clampedIndex]?.focus();
    },
    [activeCategoryIndex, onClose, visibleItems.length],
  );

  const categoryIcons = [Smile, Hand, Heart, Coffee, Globe] as const;

  const pickerContent = (
    <div
      ref={pickerRef}
      style={{
        position: "fixed",
        top: 12,
        left: 12,
        zIndex: 60,
        visibility: "hidden",
      }}
      className="ux u477-pk"
      role="dialog"
      aria-label={t("chat.reaction.add")}
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <label htmlFor={searchInputId} className="u477-sr">
        <Search className="u477-sr-icon" aria-hidden="true" />
        <input
          id={searchInputId}
          name="reaction-search"
          ref={searchInputRef}
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder={t("chat.reaction.searchPlaceholder")}
          aria-label={t("chat.reaction.searchPlaceholder")}
          autoComplete="off"
          spellCheck={false}
          className="u477-q"
        />
      </label>

      <div className="u477-rc">
        <Clock className="u477-rc-icon" aria-hidden="true" />
        <div
          className="u477-rl"
          role="group"
          aria-label={t("chat.reaction.recent")}
        >
          {recentReactions.map((emoji) => {
            const isSelected = normalizedSelected === emoji;
            return (
              <button
                key={`recent-${emoji}`}
                type="button"
                aria-label={emoji}
                aria-pressed={isSelected}
                onClick={(event) => handleSelectEmoji(emoji, event.currentTarget)}
                className={cn("u477-e", isSelected && "is-selected")}
              >
                <span aria-hidden="true">{emoji}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={cn("u477-tabs", isSearching && "is-off")}
        role="tablist"
        aria-label={t("chat.reaction.categories")}
        style={{ "--u477-i": activeCategoryIndex } as CSSProperties}
        onKeyDown={handleTabKeyDown}
      >
        <span
          className="u477-ind"
          aria-hidden="true"
          style={{ "--u477-i": activeCategoryIndex } as CSSProperties}
        />
        {CATEGORY_LABEL_KEYS.map((labelKey, categoryIndex) => {
          const CategoryIcon = categoryIcons[categoryIndex];
          const isSelected = !isSearching && activeCategoryIndex === categoryIndex;
          return (
            <button
              key={labelKey}
              ref={(buttonElement) => {
                tabButtonRefs.current[categoryIndex] = buttonElement;
              }}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-label={t(labelKey)}
              title={t(labelKey)}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => handleCategoryChange(categoryIndex)}
              className="u477-tab"
            >
              <CategoryIcon aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div
        key={gridAnimateKey}
        className={cn("u477-g", gridAnimateKey > 0 && !isSearching && "is-in")}
        role="tabpanel"
        aria-label={t(CATEGORY_LABEL_KEYS[activeCategoryIndex])}
        onKeyDown={handleGridKeyDown}
      >
        {visibleItems.length === 0 ? (
          <p className="u477-no">{t("chat.reaction.noResults")}</p>
        ) : (
          visibleItems.map((item, itemIndex) => {
            const isSelected = normalizedSelected === item.emoji;
            return (
              <button
                key={`${item.categoryIndex}-${item.emoji}`}
                ref={(buttonElement) => {
                  gridCellRefs.current[itemIndex] = buttonElement;
                }}
                type="button"
                aria-label={item.emoji}
                aria-pressed={isSelected}
                tabIndex={itemIndex === 0 ? 0 : -1}
                style={{ "--u477-d": itemIndex } as CSSProperties}
                onClick={(event) =>
                  handleSelectEmoji(item.emoji, event.currentTarget)
                }
                className={cn("u477-e", isSelected && "is-selected")}
              >
                <span aria-hidden="true">{item.emoji}</span>
              </button>
            );
          })
        )}
      </div>

      <p className="u477-live" role="status">
        {announcement}
      </p>
    </div>
  );

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(pickerContent, document.body);
}
