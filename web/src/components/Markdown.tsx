import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const proseClass = `prose prose-invert prose-gray max-w-none
  prose-headings:font-bold prose-headings:tracking-tight
  prose-h2:text-xl prose-h2:text-white prose-h2:mt-10 prose-h2:mb-4
  prose-h3:text-base prose-h3:text-gray-200 prose-h3:mt-6 prose-h3:mb-2
  prose-p:text-gray-400 prose-p:leading-relaxed
  prose-li:text-gray-400
  prose-strong:text-gray-200 prose-strong:font-semibold
  prose-table:text-sm
  prose-th:text-gray-300 prose-th:font-semibold prose-th:text-left
  prose-td:text-gray-400
  prose-a:no-underline hover:prose-a:underline
  prose-hr:border-gray-800
  prose-code:text-emerald-300 prose-code:bg-gray-800/60 prose-code:rounded prose-code:px-1
  prose-code:before:content-none prose-code:after:content-none
  prose-pre:bg-[#24292e] [&_pre_code]:bg-transparent`;

export function Markdown({ body, linkClass }: { body: string; linkClass: string }) {
  return (
    <div className={`${proseClass} ${linkClass}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
    </div>
  );
}
