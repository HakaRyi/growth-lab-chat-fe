"use client";

import DOMPurify from "dompurify";

const ALLOWED_TAGS = [
  "b",
  "strong",
  "i",
  "em",
  "u",
  "h2",
  "h3",
  "ul",
  "ol",
  "li",
  "p",
  "br",
  "code",
  "pre",
  "a",
];

const ALLOWED_ATTR = ["href", "target", "rel"];
const SAFE_HTTP_PROTOCOL = /^https?:\/\//i;

export const CHANNEL_RICH_TEXT_CLASSES = [
  "text-sm leading-6 text-primary break-words",
  "[&_h2]:mt-3 [&_h2]:mb-1.5 [&_h2]:text-base [&_h2]:font-bold [&_h2]:leading-snug [&_h2]:text-primary first:[&_h2]:mt-0",
  "[&_h3]:mt-2.5 [&_h3]:mb-1 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:leading-snug [&_h3]:text-primary first:[&_h3]:mt-0",
  "[&_p]:my-1.5 first:[&_p]:mt-0 last:[&_p]:mb-0",
  "[&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5",
  "[&_li]:my-0.5",
  "[&_a]:font-medium [&_a]:text-brand-strong [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:opacity-80",
  "[&_code]:rounded [&_code]:border [&_code]:border-default [&_code]:bg-subtle [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em]",
  "[&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-control [&_pre]:border [&_pre]:border-default [&_pre]:bg-subtle [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_pre]:leading-5",
  "[&_pre_code]:border-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-xs",
].join(" ");

export function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || !SAFE_HTTP_PROTOCOL.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function extractPlainTextFromHtml(rawHtml: string | null | undefined): string {
  if (!rawHtml || !rawHtml.trim()) return "";
  if (typeof window === "undefined") {
    return rawHtml.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  }
  const container = document.createElement("div");
  container.innerHTML = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: SAFE_HTTP_PROTOCOL,
  });
  return (container.textContent ?? "").replace(/\u00A0/g, " ").replace(/\s+/g, " ").trim();
}

export function sanitizeChannelHtml(rawHtml: string | null | undefined): string {
  if (!rawHtml || !rawHtml.trim()) return "";
  if (typeof window === "undefined") return "";

  const purified = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: SAFE_HTTP_PROTOCOL,
  });

  const container = document.createElement("div");
  container.innerHTML = purified;
  for (const anchor of container.querySelectorAll("a")) {
    const href = anchor.getAttribute("href") ?? "";
    if (!isSafeHttpUrl(href)) {
      anchor.removeAttribute("href");
      anchor.removeAttribute("target");
      anchor.removeAttribute("rel");
    } else {
      anchor.setAttribute("href", href.trim());
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noopener noreferrer nofollow");
    }
  }

  const plainText = (container.textContent ?? "").replace(/\u00A0/g, " ").trim();
  if (!plainText) return "";
  return container.innerHTML.trim();
}

export function plainTextToEditorHtml(plainText: string | null | undefined): string {
  if (!plainText || !plainText.trim()) return "";
  const escapeHtml = (input: string) =>
    input
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  return plainText
    .split(/\r?\n/)
    .map((line) => `<p>${line ? escapeHtml(line) : "<br>"}</p>`)
    .join("");
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function decorateMentionsInHtml(
  sanitizedHtml: string,
  mentionLabels: readonly string[],
  options?: { atomic?: boolean },
): string {
  if (!sanitizedHtml || typeof window === "undefined" || mentionLabels.length === 0) {
    return sanitizedHtml;
  }

  const normalizedLabels = Array.from(
    new Set(
      mentionLabels
        .map((label) => label.trim())
        .filter((label) => label.length > 0)
        .map((label) => (label.startsWith("@") ? label : `@${label}`))
        .filter((label) => label.length > 1),
    ),
  ).sort((a, b) => b.length - a.length);

  if (normalizedLabels.length === 0) {
    return sanitizedHtml;
  }

  const pattern = new RegExp(
    `(^|\\s)(${normalizedLabels.map(escapeRegExp).join("|")})(?=$|[\\s.,!?;:)\\]}"'])`,
    "gi",
  );

  const container = document.createElement("div");
  container.innerHTML = sanitizedHtml;

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest('a, code, pre, [data-mention="true"]')) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    textNodes.push(current as Text);
    current = walker.nextNode();
  }

  for (const textNode of textNodes) {
    const raw = textNode.nodeValue ?? "";
    pattern.lastIndex = 0;
    if (!pattern.test(raw)) continue;
    pattern.lastIndex = 0;

    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const match of raw.matchAll(pattern)) {
      const matchIndex = match.index ?? 0;
      const leading = match[1] ?? "";
      const token = match[2] ?? "";
      const tokenStart = matchIndex + leading.length;

      if (tokenStart > cursor) {
        fragment.appendChild(document.createTextNode(raw.slice(cursor, tokenStart)));
      }

      const span = document.createElement("span");
      span.className = "rt-mention";
      span.dataset.mention = "true";
      if (options?.atomic) {
        span.contentEditable = "false";
      }
      span.textContent = token;
      fragment.appendChild(span);

      cursor = tokenStart + token.length;
    }

    if (cursor < raw.length) {
      fragment.appendChild(document.createTextNode(raw.slice(cursor)));
    }
    textNode.parentNode?.replaceChild(fragment, textNode);
  }

  return container.innerHTML;
}
