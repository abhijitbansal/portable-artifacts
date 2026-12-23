import { chip, inline, STATUS, lookup } from './ui.mjs';
import { renderMarkdown } from '../markdown.mjs';
import { isPathSection, pathItemStyle, pathWrap } from '../story.mjs';

export function render(section, ctx) {
  const path = isPathSection(section, ctx);
  const n = section.items.length;
  const items = section.items.map((s, i) => `<li class="step"${path ? pathItemStyle(i, n) : ''}>
<div class="step-head"><strong class="step-title">${inline(s.title)}</strong>${s.status === undefined ? '' : chip(lookup(STATUS, s.status, 'todo'))}</div>
${s.text === undefined ? '' : renderMarkdown(s.text)}
</li>`);
  const list = `<ol class="steps">\n${items.join('\n')}\n</ol>`;
  return path ? pathWrap(n, list) : list;
}
