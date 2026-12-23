"use client";

import { Check, Copy } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { cn } from "@/src/lib/utils";

interface ContentSegment {
  kind: "text" | "fenced-code";
  value: string;
  language?: string;
}

const FENCED_CODE_REGEX = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
const INLINE_CODE_REGEX = /(`[^`\n]+`)/g;

function parseFencedSegments(rawText: string): ContentSegment[] {
  const segments: ContentSegment[] = [];
  let cursor = 0;

  for (const match of rawText.matchAll(FENCED_CODE_REGEX)) {
    const matchIndex = match.index ?? 0;
    if (matchIndex > cursor) {
      segments.push({
        kind: "text",
        value: rawText.slice(cursor, matchIndex),
      });
    }
    const language = (match[1] ?? "").trim();
    const codeBody = (match[2] ?? "").replace(/^\n+|\n+$/g, "");
    segments.push({
      kind: "fenced-code",
      language: language || undefined,
      value: codeBody,
    });
    cursor = matchIndex + match[0].length;
  }

  if (cursor < rawText.length) {
    segments.push({
      kind: "text",
      value: rawText.slice(cursor),
    });
  }

  return segments;
}

function FencedCodeBlock({
  code,
  language,
  tone,
}: {
  code: string;
  language?: string;
  tone: "surface" | "on-brand";
}) {
  const [copied, setCopied] = useState(false);

  function handleCopyCode() {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div
      className={cn(
        "my-1.5 overflow-hidden rounded-control border text-left font-mono text-xs",
        tone === "on-brand"
          ? "border-white/25 bg-black/25 text-white"
          : "border-default bg-subtle text-primary",
      )}
    >
      <div
        className={cn(
          "flex items-center justify-between gap-2 border-b px-2.5 py-1 text-[11px]",
          tone === "on-brand"
            ? "border-white/20 text-white/80"
            : "border-default text-secondary",
        )}
      >
        <span className="truncate font-semibold uppercase tracking-wide">
          {language || "code"}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          aria-label="Copy code"
          className={cn(
            "focus-ring inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors",
            tone === "on-brand"
              ? "hover:bg-white/15 text-white"
              : "hover:bg-surface text-secondary hover:text-primary",
          )}
        >
          {copied ? (
            <Check className="size-3" aria-hidden="true" />
          ) : (
            <Copy className="size-3" aria-hidden="true" />
          )}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-2.5 leading-relaxed whitespace-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function InlineCodeText({
  text,
  tone,
}: {
  text: string;
  tone: "surface" | "on-brand";
}) {
  const parts = text.split(INLINE_CODE_REGEX);
  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
          return (
            <code
              key={index}
              className={cn(
                "rounded px-1.5 py-0.5 font-mono text-[0.88em]",
                tone === "on-brand"
                  ? "bg-black/25 text-white"
                  : "border border-default bg-subtle text-primary",
              )}
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}

/**
 * Safely renders plain text with Markdown inline code (`code`) and fenced code blocks (```)
 * as pure React nodes (never uses dangerouslySetInnerHTML).
 */
export function ChatCodeText({
  content,
  tone = "surface",
  className,
}: {
  content: string | null | undefined;
  tone?: "surface" | "on-brand";
  className?: string;
}) {
  const segments = useMemo(
    () => (content ? parseFencedSegments(content) : []),
    [content],
  );

  if (!content) {
    return null;
  }

  return (
    <div className={cn("whitespace-pre-wrap break-words", className)}>
      {segments.map((segment, index) =>
        segment.kind === "fenced-code" ? (
          <FencedCodeBlock
            key={index}
            code={segment.value}
            language={segment.language}
            tone={tone}
          />
        ) : (
          <InlineCodeText key={index} text={segment.value} tone={tone} />
        ),
      )}
    </div>
  );
}
