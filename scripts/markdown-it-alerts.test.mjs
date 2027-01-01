import assert from "node:assert/strict";
import test from "node:test";
import markdownIt from "markdown-it";
import markdownItAttrs from "markdown-it-attrs";
import { markdownItAlerts } from "./markdown-it-alerts.mjs";

function createRenderer() {
  return markdownIt({
    html: true,
    breaks: false,
    linkify: true,
  })
    .use(markdownItAttrs, {
      leftDelimiter: "{",
      rightDelimiter: "}",
      allowedAttributes: [],
    })
    .use(markdownItAlerts);
}

const md = createRenderer();

test("supports all 6 alert types with default labels and accessible icons", () => {
  const cases = [
    ["NOTE", "note", "Note"],
    ["TIP", "tip", "Tip"],
    ["IMPORTANT", "important", "Important"],
    ["WARNING", "warning", "Warning"],
    ["CAUTION", "caution", "Caution"],
    ["TLDR", "tldr", "TL;DR"],
  ];

  for (const [marker, type, label] of cases) {
    const html = md.render(`> [!${marker}]\n> Body text.`);
    assert.match(html, new RegExp(`<div class="markdown-alert markdown-alert-${type}">`));
    assert.match(html, /<svg class="markdown-alert-icon"[^>]*aria-hidden="true"/);
    assert.match(html, new RegExp(`<span>${label}</span></p>`));
    assert.match(html, /<p>Body text\.<\/p>/);
    assert.doesNotMatch(html, /role="alert"/);
  }
});

test("matches alert markers case-insensitively", () => {
  for (const marker of ["Note", "note", "NOTE"]) {
    const html = md.render(`> [!${marker}]\n> Case test.`);
    assert.match(html, /<div class="markdown-alert markdown-alert-note">/);
    assert.match(html, /<span>Note<\/span><\/p>/);
    assert.match(html, /<p>Case test\.<\/p>/);
  }
});

test("supports blank-line-separated body (Obsidian/delegation post format)", () => {
  const input = "> [!Note]\n>\n> AI エージェントの要約テキストです。";
  const html = md.render(input);

  assert.match(html, /<div class="markdown-alert markdown-alert-note">/);
  assert.match(html, /<span>Note<\/span><\/p>/);
  assert.match(html, /<p>AI エージェントの要約テキストです。<\/p>/);
  assert.doesNotMatch(html, /<p><\/p>/);
});

test("supports immediate next-line body (GFM format)", () => {
  const input = "> [!Note]\n> First line\n> second line.";
  const html = md.render(input);

  assert.match(html, /<div class="markdown-alert markdown-alert-note">/);
  assert.match(html, /<span>Note<\/span><\/p>/);
  assert.match(html, /<p>First line\nsecond line\.<\/p>/);
});

test("supports multi-paragraph body, lists, links, and inline code", () => {
  const input = [
    "> [!Tip]",
    ">",
    "> First paragraph with `code` and [link](https://example.com).",
    ">",
    "> Second paragraph.",
    ">",
    "> - Item 1",
    "> - Item 2",
  ].join("\n");
  const html = md.render(input);

  assert.match(html, /<div class="markdown-alert markdown-alert-tip">/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<a href="https:\/\/example\.com">link<\/a>/);
  assert.match(html, /<p>Second paragraph\.<\/p>/);
  assert.match(html, /<ul>\n<li>Item 1<\/li>\n<li>Item 2<\/li>\n<\/ul>/);
});

test("supports custom titles including inline code inside span wrapper", () => {
  const simple = md.render("> [!Note] 要約\n> 本文です。");
  assert.match(simple, /<span>要約<\/span><\/p>/);
  assert.match(simple, /<p>本文です。<\/p>/);

  const withCode = md.render("> [!Tip] `Poppy` の仕組み\n> 詳細です。");
  assert.match(withCode, /<span><code>Poppy<\/code> の仕組み<\/span><\/p>/);
  assert.match(withCode, /<p>詳細です。<\/p>/);
});

test("falls back to default label when marker line has trailing spaces only", () => {
  const html = md.render("> [!Note]   \n> Body.");
  assert.match(html, /<span>Note<\/span><\/p>/);
  assert.match(html, /<p>Body\.<\/p>/);
});

test("supports header-only alert without rendering an empty body paragraph", () => {
  const html = md.render("> [!Note] タイトルのみ");
  assert.match(html, /<div class="markdown-alert markdown-alert-note">/);
  assert.match(html, /<span>タイトルのみ<\/span><\/p>/);
  assert.doesNotMatch(html, /<p><\/p>/);
  assert.equal((html.match(/<p[\s>]/g) || []).length, 1);
});

test("keeps nested plain blockquote as blockquote inside alert", () => {
  const input = "> [!Note]\n> Outer text.\n>\n> > Inner quote.";
  const html = md.render(input);

  assert.match(html, /<div class="markdown-alert markdown-alert-note">/);
  assert.match(html, /<blockquote>\n<p>Inner quote\.<\/p>\n<\/blockquote>/);
});

test("leaves regular blockquotes, unknown markers, links, and glued text unchanged", () => {
  const cases = [
    "> 通常の引用",
    "> [!UNKNOWN]\n> text",
    "> [!Note](https://example.com)",
    "> [!Note]foo",
  ];

  for (const input of cases) {
    const html = md.render(input);
    assert.match(html, /^<blockquote>/);
    assert.doesNotMatch(html, /markdown-alert/);
  }
});

test("supports TLDR and TL;DR case-insensitively with blank-line body and custom title", () => {
  for (const marker of ["TLDR", "tldr", "Tldr", "TL;DR"]) {
    const html = md.render(`> [!${marker}]\n>\n> 要約テキストです。`);
    assert.match(html, /<div class="markdown-alert markdown-alert-tldr">/);
    assert.match(html, /<span>TL;DR<\/span><\/p>/);
    assert.match(html, /<p>要約テキストです。<\/p>/);
  }

  const custom = md.render("> [!TLDR] この記事の要約\n> 本文です。");
  assert.match(custom, /<div class="markdown-alert markdown-alert-tldr">/);
  assert.match(custom, /<span>この記事の要約<\/span><\/p>/);
  assert.match(custom, /<p>本文です。<\/p>/);
});

test("preserves markdown-it-attrs attributes alongside alert classes", () => {
  const html = md.render("> [!Warning]\n> Watch out.\n{.custom-box #warn-1}");
  assert.match(
    html,
    /<div class="custom-box markdown-alert markdown-alert-warning" id="warn-1">/
  );
  assert.match(html, /<p>Watch out\.<\/p>/);
});
