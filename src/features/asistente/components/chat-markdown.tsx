import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeSanitize from 'rehype-sanitize'

/** Markdown del asistente, saneado (sin HTML crudo). */
export function ChatMarkdown({ content }: { content: string }) {
  return (
    <div className="chat-markdown text-sm leading-relaxed text-foreground">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSanitize]}
        components={{
          h1: (p) => <h3 className="mt-4 mb-2 text-base font-semibold first:mt-0" {...p} />,
          h2: (p) => <h3 className="mt-4 mb-2 text-base font-semibold first:mt-0" {...p} />,
          h3: (p) => <h3 className="mt-4 mb-2 text-base font-semibold first:mt-0" {...p} />,
          h4: (p) => <h4 className="mt-3 mb-1 font-semibold first:mt-0" {...p} />,
          p: (p) => <p className="my-2 first:mt-0 last:mb-0" {...p} />,
          ul: (p) => <ul className="my-2 list-disc space-y-1 pl-5" {...p} />,
          ol: (p) => <ol className="my-2 list-decimal space-y-1 pl-5" {...p} />,
          strong: (p) => <strong className="font-semibold" {...p} />,
          a: (p) => <a className="text-primary underline" target="_blank" rel="noreferrer noopener" {...p} />,
          code: (p) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs" {...p} />,
          table: (p) => (
            <div className="my-3 overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs" {...p} />
            </div>
          ),
          thead: (p) => <thead className="bg-muted/60" {...p} />,
          th: (p) => <th className="px-3 py-2 font-semibold whitespace-nowrap" {...p} />,
          td: (p) => <td className="border-t border-border px-3 py-2 font-mono tabular-nums" {...p} />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
