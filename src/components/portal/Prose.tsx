// Lesson text: Markdown from the database. react-markdown builds elements and never inserts raw HTML.
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function Prose({ children }: { children: string }) {
  return (
    <div className="article-prose lesson-prose">
      <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]}
        components={{
          h1: ({ children }) => <h2>{children}</h2>,
          a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
          pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
          table: ({ children }) => <div className="table-scroll" tabIndex={0} role="region" aria-label="Table"><table>{children}</table></div>,
        }}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
