import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownViewProps {
  content: string;
}

/**
 * Converts stray inline/block LaTeX math tokens ($d$, \frac{a}{b}, \times, \text{})
 * outside fenced code blocks into clean readable Unicode math.
 */
function normalizeMathTokens(md: string): string {
  const parts = md.split(/(```[\s\S]*?```)/g);
  return parts
    .map((segment) => {
      if (segment.startsWith('```')) return segment;
      return segment
        .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
        .replace(/\$([^$\n]+)\$/g, '$1')
        .replace(/\\text\{([^}]*)\}/g, '$1')
        .replace(/\\mathrm\{([^}]*)\}/g, '$1')
        .replace(/\\mathbf\{([^}]*)\}/g, '$1')
        .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1 / $2)')
        .replace(/\\sqrt\{([^}]*)\}/g, '√($1)')
        .replace(/\\times\b/g, '×')
        .replace(/\\div\b/g, '÷')
        .replace(/\\cdot\b/g, '·')
        .replace(/\\approx\b/g, '≈')
        .replace(/\\neq\b/g, '≠')
        .replace(/\\leq\b/g, '≤')
        .replace(/\\geq\b/g, '≥')
        .replace(/\\pi\b/g, 'π')
        .replace(/\\theta\b/g, 'θ')
        .replace(/\\Rightarrow\b/g, '⇒')
        .replace(/\\rightarrow\b/g, '→');
    })
    .join('');
}

export function MarkdownView({ content }: MarkdownViewProps) {
  const cleaned = normalizeMathTokens(content);

  return (
    <div
      className="prose-tutor text-[15px] leading-[1.7] break-words"
      style={{ color: 'var(--text-primary)' }}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => {
            const safeHref = href && /^https?:\/\//i.test(href) ? href : undefined;
            if (!safeHref) return <span>{children}</span>;
            return (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:opacity-80"
                style={{ color: 'var(--cyan)' }}
              >
                {children}
              </a>
            );
          },
        }}
      >
        {cleaned}
      </ReactMarkdown>
    </div>
  );
}
