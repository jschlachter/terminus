import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const proseClass = `prose max-w-none
  prose-headings:font-bold prose-headings:tracking-tight
  prose-h2:text-xl prose-h2:mt-10 prose-h2:mb-4
  prose-h3:text-base prose-h3:text-ink prose-h3:mt-6 prose-h3:mb-2
  prose-p:leading-relaxed
  prose-strong:font-semibold
  prose-table:text-sm
  prose-th:text-ink prose-th:font-semibold prose-th:text-left
  prose-a:no-underline hover:prose-a:underline
  prose-code:bg-raised/60 prose-code:rounded prose-code:px-1
  prose-code:before:content-none prose-code:after:content-none
  [&_pre_code]:bg-transparent`;

export function Markdown({ body, linkClass }: { body: string; linkClass: string }) {
  return (
    <div className={`${proseClass} ${linkClass}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
    </div>
  );
}
