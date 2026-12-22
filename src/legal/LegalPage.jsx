import privacy from '../../PRIVACY_POLICY.md?raw';
import terms from '../../TERMS_OF_SERVICE.md?raw';
import { LEGAL } from './config';

const DOCS = { '/privacy': privacy, '/terms': terms };

export const isLegalPath = (path) => path in DOCS;

// Only the Markdown used by the two documents: headings, bullets, bold, paragraphs.
const inline = (text) =>
  text.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

function render(source) {
  const filled = source.replace(/\{\{(\w+)\}\}/g, (match, key) => LEGAL[key] ?? match);
  const blocks = [];
  let list = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={`u${blocks.length}`}>{list}</ul>);
    list = [];
  };
  filled.split('\n').forEach((line, i) => {
    if (line.startsWith('- ')) { list.push(<li key={i}>{inline(line.slice(2))}</li>); return; }
    flush();
    if (line.startsWith('## ')) blocks.push(<h2 key={i}>{line.slice(3)}</h2>);
    else if (line.startsWith('# ')) blocks.push(<h1 key={i}>{line.slice(2)}</h1>);
    else if (line.trim()) blocks.push(<p key={i}>{inline(line)}</p>);
  });
  flush();
  return blocks;
}

export default function LegalPage({ path }) {
  return (
    <main className="legal-page">
      <a href="/">← Back to Expense Planner</a>
      {render(DOCS[path])}
    </main>
  );
}
