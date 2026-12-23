import { esc, inline } from './ui.mjs';
import { renderMarkdown } from '../markdown.mjs';
import { isPathSection, pathItemStyle, pathWrap } from '../story.mjs';

export function render(section, ctx) {
  const path = isPathSection(section, ctx);
  const n = section.items.length;
  const items = section.items.map((t, i) => `<li class="tl-item"${path ? pathItemStyle(i, n) : ''}>
<span class="tl-date">${esc(t.date)}</span>
<strong class="tl-title">${inline(t.title)}</strong>
${t.text === undefined ? '' : renderMarkdown(t.text)}
</li>`);
  const list = `<ol class="timeline">\n${items.join('\n')}\n</ol>`;
  return path ? pathWrap(n, list, 'tl') : list;
}
