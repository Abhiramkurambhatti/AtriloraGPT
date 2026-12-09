import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { Check, Code2, Copy } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
  onOpenInWorkspace?: (code: string, language: string) => void;
}

function extractText(node: React.ReactNode): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement(node) && node.props?.children) {
    return extractText(node.props.children);
  }
  return '';
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  onOpenInWorkspace,
}) => {
  return (
    <div className="prose-atrilora text-[15px] leading-relaxed text-neutral-800 dark:text-neutral-200 space-y-3 break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-xl font-semibold tracking-tight text-neutral-900 dark:text-ivory mt-4 mb-2">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-lg font-semibold tracking-tight text-neutral-900 dark:text-ivory mt-4 mb-2">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-base font-semibold text-neutral-900 dark:text-ivory mt-3 mb-1.5">
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="leading-7">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1.5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1.5">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-neutral-400 dark:border-neutral-600 pl-4 italic text-neutral-600 dark:text-neutral-400">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto my-3 rounded-lg border border-neutral-200 dark:border-neutral-800">
              <table className="w-full text-sm text-left">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th className="px-3 py-2 bg-neutral-100 dark:bg-neutral-900 font-medium border-b border-neutral-200 dark:border-neutral-800">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2 border-b border-neutral-200/70 dark:border-neutral-800/70">
              {children}
            </td>
          ),
          code: ({ className, children, ...props }) => {
            const match = /language-(\w+)/.exec(className || '');
            const isBlock = Boolean(match) || String(children).includes('\n');

            if (!isBlock) {
              return (
                <code
                  className="px-1.5 py-0.5 rounded bg-neutral-200/80 dark:bg-neutral-800 text-[13px] font-mono text-neutral-900 dark:text-ivory"
                  {...props}
                >
                  {children}
                </code>
              );
            }

            const language = match?.[1] || 'plaintext';
            const rawCode = extractText(children).replace(/\n$/, '');

            return (
              <CodeBlock
                language={language}
                rawCode={rawCode}
                className={className}
                onOpenInWorkspace={onOpenInWorkspace}
              >
                {children}
              </CodeBlock>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

interface CodeBlockProps {
  language: string;
  rawCode: string;
  className?: string;
  children: React.ReactNode;
  onOpenInWorkspace?: (code: string, language: string) => void;
}

const CodeBlock: React.FC<CodeBlockProps> = ({
  language,
  rawCode,
  className,
  children,
  onOpenInWorkspace,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(rawCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-[#0d1117]">
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#161b22] border-b border-neutral-800 text-xs text-neutral-400">
        <span className="font-mono uppercase tracking-wider text-[11px]">
          {language}
        </span>
        <div className="flex items-center gap-2">
          {onOpenInWorkspace && (
            <button
              type="button"
              onClick={() => onOpenInWorkspace(rawCode, language)}
              className="flex items-center gap-1 px-2 py-1 rounded hover:bg-neutral-800 hover:text-ivory transition-colors"
              title="Open in Developer Workspace"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Workspace</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-1 rounded hover:bg-neutral-800 hover:text-ivory transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
      <div className="p-3.5 overflow-x-auto text-[13px] leading-6">
        <code className={className}>{children}</code>
      </div>
    </div>
  );
};
