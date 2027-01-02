const ALERT_TYPES = {
  note: {
    label: "Note",
    icon: '<svg class="markdown-alert-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg>',
  },
  tip: {
    label: "Tip",
    icon: '<svg class="markdown-alert-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 18h6M10 21h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/></svg>',
  },
  important: {
    label: "Important",
    icon: '<svg class="markdown-alert-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM12 7v4M12 14h.01"/></svg>',
  },
  warning: {
    label: "Warning",
    icon: '<svg class="markdown-alert-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01"/></svg>',
  },
  caution: {
    label: "Caution",
    icon: '<svg class="markdown-alert-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><path d="M12 8v4M12 16h.01"/></svg>',
  },
  tldr: {
    label: "TL;DR",
    icon: '<svg class="markdown-alert-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 12h6M9 16h4"/></svg>',
  },
};

const ALERT_MARKER_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION|TL;?DR)\](?:([ \t]+)(.*))?$/i;

function findClosingBlockquote(tokens, openIdx) {
  let depth = 0;
  for (let j = openIdx; j < tokens.length; j += 1) {
    if (tokens[j].type === "blockquote_open") {
      depth += 1;
    } else if (tokens[j].type === "blockquote_close") {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return -1;
}

function buildTitleChildren(state, restText, trailingTokens, type) {
  const titleChildren = [];

  if (restText) {
    const restToken = new state.Token("text", "", 0);
    restToken.content = restText;
    titleChildren.push(restToken);
  }

  for (const token of trailingTokens) {
    titleChildren.push(token);
  }

  while (
    titleChildren.length > 0 &&
    titleChildren[0].type === "text" &&
    titleChildren[0].content.trim() === ""
  ) {
    titleChildren.shift();
  }

  if (titleChildren.length > 0 && titleChildren[titleChildren.length - 1].type === "text") {
    const last = titleChildren[titleChildren.length - 1];
    last.content = last.content.replace(/[ \t]+$/, "");
    if (last.content === "") {
      titleChildren.pop();
    }
  }

  if (titleChildren.length === 0) {
    const defaultTitle = new state.Token("text", "", 0);
    defaultTitle.content = ALERT_TYPES[type].label;
    titleChildren.push(defaultTitle);
  }

  return titleChildren;
}

export function markdownItAlerts(md) {
  md.core.ruler.push("markdown_alerts", (state) => {
    const { tokens } = state;

    for (let i = 0; i < tokens.length; i += 1) {
      const openToken = tokens[i];
      if (openToken.type !== "blockquote_open") continue;

      const closeIdx = findClosingBlockquote(tokens, i);
      if (closeIdx === -1) continue;

      const closeToken = tokens[closeIdx];
      if (
        tokens[i + 1]?.type !== "paragraph_open" ||
        tokens[i + 2]?.type !== "inline" ||
        tokens[i + 3]?.type !== "paragraph_close"
      ) {
        continue;
      }

      const inlineToken = tokens[i + 2];
      const children = inlineToken.children;
      if (!children || children.length === 0 || children[0].type !== "text") {
        continue;
      }

      const breakIdx = children.findIndex(
        (child) => child.type === "softbreak" || child.type === "hardbreak"
      );
      const lineEndIdx = breakIdx === -1 ? children.length : breakIdx;

      const match = children[0].content.match(ALERT_MARKER_RE);
      if (!match) continue;

      // Guard against non-whitespace immediately following ']' across token boundaries,
      // e.g. `> [!Note](https://example.com)` or `> [!Note]` + inline markup with no space.
      if (!match[2] && lineEndIdx > 1) continue;

      const type = match[1].toLowerCase().replace(";", "");
      const titleChildren = buildTitleChildren(
        state,
        match[3] || "",
        children.slice(1, lineEndIdx),
        type
      );

      const titleOpen = new state.Token("markdown_alert_title_open", "p", 1);
      titleOpen.block = true;
      titleOpen.meta = { type };
      titleOpen.level = openToken.level + 1;

      const titleInline = new state.Token("inline", "", 0);
      titleInline.children = titleChildren;
      titleInline.level = openToken.level + 2;
      titleInline.content = titleChildren.map((token) => token.content).join("");

      const titleClose = new state.Token("markdown_alert_title_close", "p", -1);
      titleClose.block = true;
      titleClose.level = openToken.level + 1;

      openToken.type = "markdown_alert_open";
      openToken.tag = "div";
      openToken.attrJoin("class", `markdown-alert markdown-alert-${type}`);

      closeToken.type = "markdown_alert_close";
      closeToken.tag = "div";

      if (breakIdx === -1 || breakIdx === children.length - 1) {
        // Case A: marker line is the entire first paragraph (e.g. blank line or list follows, or title-only).
        tokens.splice(i + 1, 3, titleOpen, titleInline, titleClose);
        i += 3;
      } else {
        // Case B: body text follows on the next line within the same paragraph.
        inlineToken.children = children.slice(breakIdx + 1);
        inlineToken.content = inlineToken.content.replace(/^[^\r\n]*\r?\n/, "");
        tokens.splice(i + 1, 0, titleOpen, titleInline, titleClose);
        i += 3;
      }
    }
  });

  md.renderer.rules.markdown_alert_title_open = (tokens, idx) => {
    const type = tokens[idx].meta?.type;
    const icon = ALERT_TYPES[type]?.icon ?? ALERT_TYPES.note.icon;
    return `<p class="markdown-alert-title">${icon}<span>`;
  };

  md.renderer.rules.markdown_alert_title_close = () => "</span></p>\n";
}
