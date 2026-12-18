"use client";

import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

export function MarkdownKatexPreview({ content }: { content: string }) {
  return (
    <div className="prose prose-sm prose-zinc max-w-none rounded-md border border-zinc-200 bg-zinc-50 p-3">
      {content.trim() ? (
        <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
          {content}
        </ReactMarkdown>
      ) : (
        <p className="text-xs text-zinc-400">Live KaTeX & Markdown preview...</p>
      )}
    </div>
  );
}
