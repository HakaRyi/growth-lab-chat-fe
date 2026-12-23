"use client";

import {
  Bold,
  Code2,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Underline,
  X,
} from "lucide-react";
import {
  type ReactNode,
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import "./channel-rich-text-toolbar.css";
import {
  CHANNEL_RICH_TEXT_CLASSES,
  decorateMentionsInHtml,
  extractPlainTextFromHtml,
  isSafeHttpUrl,
  sanitizeChannelHtml,
} from "./channel-rich-text";

export interface ChannelRichTextEditorHandle {
  focus: () => void;
  insertText: (text: string) => void;
  replaceTextBeforeCaret: (charsToDelete: number, replacement: string) => void;
  insertMentionBeforeCaret: (charsToDelete: number, mentionText: string) => void;
}

interface ActiveFormats {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  h2: boolean;
  h3: boolean;
  ul: boolean;
  ol: boolean;
}

const DEFAULT_FORMATS: ActiveFormats = {
  bold: false,
  italic: false,
  underline: false,
  h2: false,
  h3: false,
  ul: false,
  ol: false,
};

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isMentionChipElement(node: Node | null): boolean {
  return (
    node instanceof HTMLElement &&
    node.getAttribute("data-mention") === "true"
  );
}

function findLastTextNodeInside(node: Node): Text | null {
  if (isMentionChipElement(node)) return null;
  if (node.nodeType === Node.TEXT_NODE) {
    return node as Text;
  }
  for (let i = node.childNodes.length - 1; i >= 0; i -= 1) {
    const found = findLastTextNodeInside(node.childNodes[i]);
    if (found) return found;
  }
  return null;
}

function findPreviousTextNode(root: HTMLElement, fromNode: Node): Text | null {
  let current: Node | null = fromNode;
  while (current && current !== root) {
    let sibling = current.previousSibling;
    while (sibling) {
      if (isMentionChipElement(sibling)) {
        return null;
      }
      const found = findLastTextNodeInside(sibling);
      if (found) return found;
      sibling = sibling.previousSibling;
    }
    current = current.parentNode;
  }
  return null;
}

function deleteCharsBeforeCaret(
  root: HTMLElement,
  range: Range,
  charsToDelete: number,
): Range {
  if (!range.collapsed) {
    range.deleteContents();
  }
  let remaining = Math.max(0, charsToDelete);
  if (remaining === 0) return range;

  let textNode: Text | null = null;
  let offset = 0;

  if (range.endContainer.nodeType === Node.TEXT_NODE) {
    textNode = range.endContainer as Text;
    offset = range.endOffset;
  } else if (range.endContainer.nodeType === Node.ELEMENT_NODE) {
    const container = range.endContainer;
    for (let i = range.endOffset - 1; i >= 0; i -= 1) {
      const child = container.childNodes[i];
      if (isMentionChipElement(child)) break;
      const found = findLastTextNodeInside(child);
      if (found) {
        textNode = found;
        offset = found.length;
        break;
      }
    }
    if (!textNode && container !== root) {
      textNode = findPreviousTextNode(root, container);
      offset = textNode ? textNode.length : 0;
    }
  }

  while (remaining > 0 && textNode) {
    if (offset > 0) {
      const take = Math.min(offset, remaining);
      const start = offset - take;
      textNode.deleteData(start, take);
      remaining -= take;

      if (textNode.length === 0 && textNode.parentNode) {
        const parent = textNode.parentNode;
        const idx = Array.prototype.indexOf.call(parent.childNodes, textNode);
        const prev = findPreviousTextNode(root, textNode);
        parent.removeChild(textNode);
        range.setStart(parent, Math.max(0, idx));
        range.collapse(true);
        textNode = prev;
        offset = prev ? prev.length : 0;
        continue;
      }

      range.setStart(textNode, start);
      range.collapse(true);
      offset = start;
      if (remaining > 0) {
        textNode = findPreviousTextNode(root, textNode);
        offset = textNode ? textNode.length : 0;
      }
    } else {
      textNode = findPreviousTextNode(root, textNode);
      offset = textNode ? textNode.length : 0;
    }
  }

  return range;
}

const emptySubscribe = () => () => undefined;

const detectMacPlatform = () =>
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");

type ToolbarActionId =
  | "bold"
  | "italic"
  | "underline"
  | "h2"
  | "h3"
  | "ul"
  | "ol"
  | "link"
  | "code";

interface ToolbarActionItem {
  id: ToolbarActionId;
  label: string;
  keys: string[];
  ariaShortcut: string;
  pressed?: boolean;
  icon: ReactNode;
}

export function ChannelRichTextContent({
  html,
  fallbackPlainText,
  mentionLabels,
  className,
}: {
  html: string;
  fallbackPlainText: string | null;
  mentionLabels?: readonly string[];
  className?: string;
}) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  if (!isClient) {
    return (
      <p
        className={cn(
          "whitespace-pre-wrap break-words text-sm leading-6 text-primary",
          className,
        )}
      >
        {fallbackPlainText ?? ""}
      </p>
    );
  }

  const cleanHtml = sanitizeChannelHtml(html);
  if (!cleanHtml) {
    return (
      <p
        className={cn(
          "whitespace-pre-wrap break-words text-sm leading-6 text-primary",
          className,
        )}
      >
        {fallbackPlainText ?? ""}
      </p>
    );
  }

  const renderedHtml =
    mentionLabels && mentionLabels.length > 0
      ? decorateMentionsInHtml(cleanHtml, mentionLabels)
      : cleanHtml;

  return (
    <div
      className={cn(CHANNEL_RICH_TEXT_CLASSES, className)}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
}

export const ChannelRichTextEditor = forwardRef<
  ChannelRichTextEditorHandle,
  {
    id?: string;
    initialHtml: string;
    initialMentionLabels?: readonly string[];
    placeholder: string;
    disabled?: boolean;
    onChange: (next: { html: string; plainText: string }) => void;
    onCaretMentionQuery?: (textBeforeCaret: string | null) => void;
    onKeyDown?: (event: React.KeyboardEvent<HTMLDivElement>) => void;
    onPasteImages?: (files: File[]) => void;
  }
>(function ChannelRichTextEditor(
  {
    id,
    initialHtml,
    initialMentionLabels,
    placeholder,
    disabled = false,
    onChange,
    onCaretMentionQuery,
    onKeyDown,
    onPasteImages,
  },
  ref,
) {
  const { t } = useI18n();
  const tooltipId = useId();
  const isMac = useSyncExternalStore(emptySubscribe, detectMacPlatform, () => false);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const toolbarWrapRef = useRef<HTMLDivElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Partial<Record<ToolbarActionId, HTMLButtonElement | null>>>({});
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const lastCloseAtRef = useRef(0);
  const mutedIdRef = useRef<ToolbarActionId | null>(null);
  const activeIdRef = useRef<ToolbarActionId | null>(null);
  const [formats, setFormats] = useState<ActiveFormats>(DEFAULT_FORMATS);
  const [isEmpty, setIsEmpty] = useState(() => !extractPlainTextFromHtml(initialHtml));
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [tipState, setTipState] = useState<{
    id: ToolbarActionId | null;
    lastId: ToolbarActionId | null;
    glide: boolean;
  }>({ id: null, lastId: null, glide: false });

  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeChannelHtml(initialHtml);
    el.innerHTML =
      initialMentionLabels && initialMentionLabels.length > 0
        ? decorateMentionsInHtml(clean, initialMentionLabels, { atomic: true })
        : clean;
    setIsEmpty(!extractPlainTextFromHtml(el.innerHTML));
  }, [initialHtml, initialMentionLabels]);

  const readSelectionInsideEditor = useCallback((): Range | null => {
    const el = editorRef.current;
    const selection = window.getSelection();
    if (!el || !selection || selection.rangeCount === 0) return null;
    const range = selection.getRangeAt(0);
    return el.contains(range.commonAncestorContainer) ? range : null;
  }, []);

  const syncFormatsAndMention = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const range = readSelectionInsideEditor();
    if (range) {
      savedRangeRef.current = range.cloneRange();
    }

    try {
      const blockValue = String(document.queryCommandValue("formatBlock") ?? "").toLowerCase();
      setFormats({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
        h2: blockValue === "h2",
        h3: blockValue === "h3",
        ul: document.queryCommandState("insertUnorderedList"),
        ol: document.queryCommandState("insertOrderedList"),
      });
    } catch {
      setFormats(DEFAULT_FORMATS);
    }

    if (onCaretMentionQuery) {
      if (!range || !range.collapsed) {
        onCaretMentionQuery(null);
      } else {
        let blockNode: Node = el;
        let curr: Node | null = range.endContainer;
        while (curr && curr !== el) {
          if (
            curr instanceof HTMLElement &&
            /^(P|DIV|LI|H2|H3|PRE)$/.test(curr.tagName)
          ) {
            blockNode = curr;
            break;
          }
          curr = curr.parentNode;
        }
        const prefixRange = document.createRange();
        prefixRange.setStart(blockNode, 0);
        prefixRange.setEnd(range.endContainer, range.endOffset);
        onCaretMentionQuery(prefixRange.toString());
      }
    }
  }, [onCaretMentionQuery, readSelectionInsideEditor]);

  const emitChange = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const cleanHtml = sanitizeChannelHtml(el.innerHTML);
    const plainText = extractPlainTextFromHtml(cleanHtml);
    setIsEmpty(!plainText);
    onChange({ html: cleanHtml, plainText });
    syncFormatsAndMention();
  }, [onChange, syncFormatsAndMention]);

  const restoreOrCreateEndRange = useCallback((): Range | null => {
    const el = editorRef.current;
    if (!el) return null;
    el.focus();
    const selection = window.getSelection();
    if (!selection) return null;
    let range = readSelectionInsideEditor();
    if (!range && savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
      range = savedRangeRef.current.cloneRange();
      selection.removeAllRanges();
      selection.addRange(range);
    }
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    return range;
  }, [readSelectionInsideEditor]);

  useImperativeHandle(
    ref,
    () => ({
      focus() {
        editorRef.current?.focus();
      },
      insertText(text: string) {
        if (disabled) return;
        const range = restoreOrCreateEndRange();
        if (!range) return;
        range.deleteContents();
        const textNode = document.createTextNode(text);
        range.insertNode(textNode);
        range.setStart(textNode, textNode.length);
        range.collapse(true);
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
        }
        emitChange();
      },
      replaceTextBeforeCaret(charsToDelete: number, replacement: string) {
        const el = editorRef.current;
        if (disabled || !el) return;
        const range = restoreOrCreateEndRange();
        if (!range) return;
        deleteCharsBeforeCaret(el, range, charsToDelete);
        const textNode = document.createTextNode(replacement);
        range.insertNode(textNode);
        range.setStart(textNode, textNode.length);
        range.collapse(true);
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
        }
        emitChange();
      },
      insertMentionBeforeCaret(charsToDelete: number, mentionText: string) {
        const el = editorRef.current;
        if (disabled || !el) return;
        const range = restoreOrCreateEndRange();
        if (!range) return;
        deleteCharsBeforeCaret(el, range, charsToDelete);

        const mentionSpan = document.createElement("span");
        mentionSpan.className = "rt-mention";
        mentionSpan.dataset.mention = "true";
        mentionSpan.contentEditable = "false";
        mentionSpan.textContent = mentionText.trim();

        const spaceNode = document.createTextNode("\u00A0");
        range.insertNode(spaceNode);
        range.insertNode(mentionSpan);
        range.setStart(spaceNode, spaceNode.length);
        range.collapse(true);

        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
        }
        emitChange();
      },
    }),
    [disabled, emitChange, restoreOrCreateEndRange],
  );

  const runCommand = useCallback(
    (command: string, value?: string) => {
      if (disabled) return;
      restoreOrCreateEndRange();
      document.execCommand(command, false, value);
      emitChange();
    },
    [disabled, emitChange, restoreOrCreateEndRange],
  );

  const toggleHeading = useCallback(
    (tag: "h2" | "h3") => {
      if (disabled) return;
      restoreOrCreateEndRange();
      const isActive = tag === "h2" ? formats.h2 : formats.h3;
      document.execCommand("formatBlock", false, isActive ? "<p>" : `<${tag}>`);
      emitChange();
    },
    [disabled, emitChange, formats.h2, formats.h3, restoreOrCreateEndRange],
  );

  const handleInsertCode = useCallback(() => {
    if (disabled) return;
    const range = restoreOrCreateEndRange();
    if (!range) return;
    const selected = range.toString();
    const html =
      selected && !selected.includes("\n")
        ? `<code>${escapeHtmlText(selected)}</code>&nbsp;`
        : `<pre><code>${escapeHtmlText(selected || "code")}</code></pre><p><br></p>`;
    document.execCommand("insertHTML", false, html);
    emitChange();
  }, [disabled, emitChange, restoreOrCreateEndRange]);

  const handleOpenLinkBar = useCallback(() => {
    if (disabled) return;
    const range = readSelectionInsideEditor();
    if (range) savedRangeRef.current = range.cloneRange();
    setLinkError(null);
    setLinkUrl("https://");
    setLinkOpen((prev) => !prev);
  }, [disabled, readSelectionInsideEditor]);

  const handleApplyLink = () => {
    const trimmed = linkUrl.trim();
    if (!isSafeHttpUrl(trimmed)) {
      setLinkError(t("chat.channel.richTextInvalidUrl"));
      return;
    }
    const range = restoreOrCreateEndRange();
    if (!range) return;
    const label = range.toString().trim() || trimmed;
    const safeHref = escapeHtmlText(trimmed);
    const safeLabel = escapeHtmlText(label);
    document.execCommand(
      "insertHTML",
      false,
      `<a href="${safeHref}" target="_blank" rel="noopener noreferrer nofollow">${safeLabel}</a>&nbsp;`,
    );
    setLinkOpen(false);
    setLinkUrl("");
    setLinkError(null);
    emitChange();
  };

  const showTip = useCallback((id: ToolbarActionId, glide: boolean) => {
    activeIdRef.current = id;
    setTipState({ id, lastId: id, glide });
  }, []);

  const hideTip = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (!activeIdRef.current) return;
    activeIdRef.current = null;
    lastCloseAtRef.current = Date.now();
    setTipState((prev) => ({ id: null, lastId: prev.lastId, glide: prev.glide }));
  }, []);

  const wantTip = useCallback(
    (id: ToolbarActionId) => {
      if (mutedIdRef.current === id) return;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      if (activeIdRef.current === id) return;
      if (activeIdRef.current !== null || Date.now() - lastCloseAtRef.current < 300) {
        showTip(id, activeIdRef.current !== null);
      } else {
        openTimerRef.current = window.setTimeout(() => {
          openTimerRef.current = null;
          showTip(id, false);
        }, 350);
      }
    },
    [showTip],
  );

  const unwantTip = useCallback(
    (id: ToolbarActionId) => {
      if (mutedIdRef.current === id) mutedIdRef.current = null;
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        hideTip();
      }, 100);
    },
    [hideTip],
  );

  useLayoutEffect(() => {
    if (!tipState.id) return;
    const root = toolbarWrapRef.current;
    const tip = tipRef.current;
    const btn = btnRefs.current[tipState.id];
    if (!root || !tip || !btn) return;
    const rr = root.getBoundingClientRect();
    const br = btn.getBoundingClientRect();
    const scale = rr.width / root.offsetWidth || 1;
    const cx = (br.left - rr.left + br.width / 2) / scale;
    const top = (br.top - rr.top) / scale;
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const x = Math.max(6, Math.min(root.offsetWidth - 6 - w, cx - w / 2));
    const y = top - h - 10;
    const ax = Math.max(10, Math.min(w - 10, cx - x));
    tip.style.setProperty("--x", `${x.toFixed(1)}px`);
    tip.style.setProperty("--y", `${y.toFixed(1)}px`);
    tip.style.setProperty("--ax", `${ax.toFixed(1)}px`);
  }, [tipState.id]);

  const handleToolbarAction = (id: ToolbarActionId) => {
    switch (id) {
      case "bold":
        runCommand("bold");
        break;
      case "italic":
        runCommand("italic");
        break;
      case "underline":
        runCommand("underline");
        break;
      case "h2":
        toggleHeading("h2");
        break;
      case "h3":
        toggleHeading("h3");
        break;
      case "ul":
        runCommand("insertUnorderedList");
        break;
      case "ol":
        runCommand("insertOrderedList");
        break;
      case "link":
        handleOpenLinkBar();
        break;
      case "code":
        handleInsertCode();
        break;
    }
  };

  const toolbarGroups = useMemo<ToolbarActionItem[][]>(() => {
    const mod = isMac ? "⌘" : "Ctrl";
    const alt = isMac ? "⌥" : "Alt";
    const shift = isMac ? "⇧" : "Shift";
    const prefix = isMac ? "Meta+" : "Control+";

    return [
      [
        {
          id: "bold",
          label: t("chat.channel.richTextBoldAria"),
          keys: [mod, "B"],
          ariaShortcut: `${prefix}B`,
          pressed: formats.bold,
          icon: <Bold className="size-[18px]" aria-hidden="true" />,
        },
        {
          id: "italic",
          label: t("chat.channel.richTextItalicAria"),
          keys: [mod, "I"],
          ariaShortcut: `${prefix}I`,
          pressed: formats.italic,
          icon: <Italic className="size-[18px]" aria-hidden="true" />,
        },
        {
          id: "underline",
          label: t("chat.channel.richTextUnderlineAria"),
          keys: [mod, "U"],
          ariaShortcut: `${prefix}U`,
          pressed: formats.underline,
          icon: <Underline className="size-[18px]" aria-hidden="true" />,
        },
      ],
      [
        {
          id: "h2",
          label: t("chat.channel.richTextH2Aria"),
          keys: [mod, alt, "2"],
          ariaShortcut: `${prefix}Alt+2`,
          pressed: formats.h2,
          icon: <Heading2 className="size-[18px]" aria-hidden="true" />,
        },
        {
          id: "h3",
          label: t("chat.channel.richTextH3Aria"),
          keys: [mod, alt, "3"],
          ariaShortcut: `${prefix}Alt+3`,
          pressed: formats.h3,
          icon: <Heading3 className="size-[18px]" aria-hidden="true" />,
        },
      ],
      [
        {
          id: "ul",
          label: t("chat.channel.richTextBulletListAria"),
          keys: [mod, shift, "8"],
          ariaShortcut: `${prefix}Shift+8`,
          pressed: formats.ul,
          icon: <List className="size-[18px]" aria-hidden="true" />,
        },
        {
          id: "ol",
          label: t("chat.channel.richTextOrderedListAria"),
          keys: [mod, shift, "7"],
          ariaShortcut: `${prefix}Shift+7`,
          pressed: formats.ol,
          icon: <ListOrdered className="size-[18px]" aria-hidden="true" />,
        },
      ],
      [
        {
          id: "link",
          label: t("chat.channel.richTextLinkAria"),
          keys: [mod, "K"],
          ariaShortcut: `${prefix}K`,
          pressed: linkOpen,
          icon: <Link2 className="size-[18px]" aria-hidden="true" />,
        },
        {
          id: "code",
          label: t("chat.channel.codeBlockBtnAria"),
          keys: [mod, "E"],
          ariaShortcut: `${prefix}E`,
          icon: <Code2 className="size-[18px]" aria-hidden="true" />,
        },
      ],
    ];
  }, [
    formats.bold,
    formats.h2,
    formats.h3,
    formats.italic,
    formats.ol,
    formats.ul,
    formats.underline,
    isMac,
    linkOpen,
    t,
  ]);

  const activeTipAction = useMemo(() => {
    const targetId = tipState.id ?? tipState.lastId;
    if (!targetId) return null;
    for (const group of toolbarGroups) {
      const found = group.find((item) => item.id === targetId);
      if (found) return found;
    }
    return null;
  }, [tipState.id, tipState.lastId, toolbarGroups]);

  const handleEditorKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || disabled) return;

    const mod = event.ctrlKey || event.metaKey;
    if (!mod) return;

    const key = event.key.toLowerCase();
    if (!event.altKey && !event.shiftKey) {
      if (key === "b") {
        event.preventDefault();
        runCommand("bold");
        return;
      }
      if (key === "i") {
        event.preventDefault();
        runCommand("italic");
        return;
      }
      if (key === "u") {
        event.preventDefault();
        runCommand("underline");
        return;
      }
      if (key === "k") {
        event.preventDefault();
        handleOpenLinkBar();
        return;
      }
      if (key === "e") {
        event.preventDefault();
        handleInsertCode();
        return;
      }
    }

    if (event.altKey && !event.shiftKey) {
      if (event.key === "2" || event.code === "Digit2") {
        event.preventDefault();
        toggleHeading("h2");
        return;
      }
      if (event.key === "3" || event.code === "Digit3") {
        event.preventDefault();
        toggleHeading("h3");
        return;
      }
    }

    if (event.shiftKey && !event.altKey) {
      if (event.key === "8" || event.key === "*" || event.code === "Digit8") {
        event.preventDefault();
        runCommand("insertUnorderedList");
        return;
      }
      if (event.key === "7" || event.key === "&" || event.code === "Digit7") {
        event.preventDefault();
        runCommand("insertOrderedList");
      }
    }
  };

  return (
    <div>
      <div
        ref={toolbarWrapRef}
        className="rt-toolbar-wrap"
        onKeyDown={(e) => {
          if (e.key === "Escape" && activeIdRef.current) {
            e.preventDefault();
            e.stopPropagation();
            mutedIdRef.current = activeIdRef.current;
            hideTip();
          }
        }}
      >
        <div
          role="toolbar"
          aria-label={t("chat.channel.richTextToolbarAria")}
          className="rt-bar"
        >
          {toolbarGroups.map((group, groupIndex) => (
            <div key={group[0]?.id ?? groupIndex} className="contents">
              {groupIndex > 0 ? <span aria-hidden="true" className="rt-sep" /> : null}
              {group.map((item) => {
                const isTipShown = tipState.id === item.id;
                return (
                  <button
                    key={item.id}
                    ref={(node) => {
                      btnRefs.current[item.id] = node;
                    }}
                    type="button"
                    disabled={disabled}
                    aria-pressed={item.pressed}
                    aria-label={item.label}
                    aria-keyshortcuts={item.ariaShortcut}
                    aria-describedby={isTipShown ? tooltipId : undefined}
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerDown={() => {
                      mutedIdRef.current = item.id;
                      hideTip();
                    }}
                    onPointerEnter={(e) => {
                      if (e.pointerType !== "touch") wantTip(item.id);
                    }}
                    onPointerLeave={() => unwantTip(item.id)}
                    onFocus={(e) => {
                      if (e.currentTarget.matches(":focus-visible")) wantTip(item.id);
                    }}
                    onBlur={() => unwantTip(item.id)}
                    onClick={() => handleToolbarAction(item.id)}
                    className={cn("rt-btn", isTipShown && "is-on")}
                  >
                    {item.icon}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div
          ref={tipRef}
          id={tooltipId}
          role="tooltip"
          aria-hidden={!tipState.id}
          className={cn(
            "rt-tip",
            tipState.glide && "is-glide",
            tipState.id && "is-on",
          )}
        >
          <div className="rt-in">
            <span>{activeTipAction?.label ?? ""}</span>
            <kbd>
              {(activeTipAction?.keys ?? []).map((k, idx) => (
                <span key={`${activeTipAction?.id ?? "k"}-${idx}`}>{k}</span>
              ))}
            </kbd>
            <i aria-hidden="true" className="rt-ar" />
          </div>
        </div>
      </div>

      {linkOpen ? (
        <div className="border-b border-default/60 bg-canvas/70 px-2.5 py-2">
          <div className="flex items-center gap-2">
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                if (linkError) setLinkError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleApplyLink();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setLinkOpen(false);
                }
              }}
              placeholder={t("chat.channel.richTextLinkPlaceholder")}
              aria-label={t("chat.channel.richTextLinkPlaceholder")}
              className="focus-ring h-8 min-w-0 flex-1 rounded-control border border-default bg-surface px-2.5 text-xs text-primary placeholder:text-secondary"
              autoFocus
            />
            <Button type="button" size="sm" onClick={handleApplyLink}>
              {t("chat.channel.richTextLinkApplyBtn")}
            </Button>
            <button
              type="button"
              onClick={() => setLinkOpen(false)}
              aria-label={t("chat.channel.cancelBtn")}
              className="focus-ring grid size-8 place-items-center rounded-control text-secondary hover:bg-subtle hover:text-primary"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          {linkError ? <p className="mt-1 text-[11px] text-danger">{linkError}</p> : null}
        </div>
      ) : null}

      <div className="relative">
        {isEmpty ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-2.5 text-sm text-secondary"
          >
            {placeholder}
          </span>
        ) : null}
        <div
          ref={editorRef}
          id={id}
          role="textbox"
          aria-multiline="true"
          aria-label={t("chat.channel.postContentLabel")}
          contentEditable={!disabled}
          suppressContentEditableWarning
          onInput={emitChange}
          onKeyUp={syncFormatsAndMention}
          onMouseUp={syncFormatsAndMention}
          onKeyDown={handleEditorKeyDown}
          onPaste={(e) => {
            const clipboardFiles = Array.from(e.clipboardData?.files ?? []);
            const imageFiles = clipboardFiles.filter((file) => file.type.startsWith("image/"));
            if (imageFiles.length > 0 && onPasteImages) {
              e.preventDefault();
              onPasteImages(imageFiles);
              return;
            }
            const htmlData = e.clipboardData?.getData("text/html") ?? "";
            const plainData = e.clipboardData?.getData("text/plain") ?? "";
            if (htmlData) {
              e.preventDefault();
              const cleanPaste = sanitizeChannelHtml(htmlData);
              if (cleanPaste) {
                document.execCommand("insertHTML", false, cleanPaste);
              } else if (plainData) {
                document.execCommand("insertText", false, plainData);
              }
              emitChange();
            }
          }}
          className={cn(
            CHANNEL_RICH_TEXT_CLASSES,
            "min-h-40 max-h-72 overflow-y-auto px-3 py-2.5 focus:outline-none",
            disabled && "cursor-not-allowed opacity-60",
          )}
        />
      </div>
    </div>
  );
});
