import { Window } from "happy-dom";
import { describe, expect, it } from "vitest";

import { formatCommentText } from "./commentUtils";

const window = new Window();
const document = window.document;

describe("formatCommentText", () => {
  const parseHtml = (html: string) => {
    document.body.innerHTML = html;
    return document.body;
  };

  const getQuoteBlocks = (html: string) => {
    const body = parseHtml(html);
    return Array.from(body.querySelectorAll("div"));
  };

  it("handles empty input", () => {
    expect(formatCommentText("")).toBe("");
  });

  it("returns plain text unchanged", () => {
    const input = "Hello world";
    expect(formatCommentText(input)).toBe("Hello world");
  });

  it("detects a simple block quote with >", () => {
    const input = "> This is a quote";
    const output = formatCommentText(input);
    expect(output).toContain("This is a quote");

    // Check structure
    const blocks = getQuoteBlocks(output);
    expect(blocks.length).toBe(1);
    expect(blocks[0]?.textContent).toContain("This is a quote");
  });

  it("detects a block quote with &gt;", () => {
    const input = "&gt; This is a quote";
    const output = formatCommentText(input);
    expect(output).toContain("This is a quote");

    const blocks = getQuoteBlocks(output);
    expect(blocks.length).toBe(1);
    expect(blocks[0]?.textContent).toContain("This is a quote");
  });

  it("handles quote amidst paragraphs", () => {
    const input = "First line<p>> Quote line<p>Reply line";
    const output = formatCommentText(input);

    // Expect: "First line" ... <p> ... <div ...>Quote line</div> ... <p> ... "Reply line"
    expect(output).toContain("First line");
    expect(output).toContain("Reply line");
    expect(output).toContain("<div");

    const body = parseHtml(output);
    expect(body.childNodes.length).toBeGreaterThan(0);
    // Rough check of content
    expect(body.textContent).toContain("First line");
    expect(body.textContent).toContain("Quote line");
    expect(body.textContent).toContain("Reply line");
  });

  it("preserves links inside quotes", () => {
    const input = "> Quote with <a href='foo'>link</a>";
    const output = formatCommentText(input);
    expect(output).toContain("<a href='foo'>link</a>");
    expect(output).toContain("Quote with");

    const blocks = getQuoteBlocks(output);
    expect(blocks.length).toBe(1);
    expect(blocks[0]?.querySelector("a")?.getAttribute("href")).toBe("foo");
  });

  it("detects block quote in complex user example", () => {
    const input = "&gt; I've often dreamed of a system...<p>Have a bot...";
    const output = formatCommentText(input);
    expect(output).toContain("I've often dreamed");

    const blocks = getQuoteBlocks(output);
    expect(blocks.length).toBe(1);
    expect(blocks[0]?.textContent).toContain("I've often dreamed");
  });

  it("does not wrap lines where > is not leading", () => {
    const input = "This is not a quote > just text";
    const output = formatCommentText(input);
    expect(output).toBe(input);
    expect(getQuoteBlocks(output).length).toBe(0);
  });

  it("wraps when > is preceded by whitespace", () => {
    const input = "   > Indented quote";
    const output = formatCommentText(input);
    const blocks = getQuoteBlocks(output);
    expect(blocks.length).toBe(1);
    expect(blocks[0]?.textContent).toContain("Indented quote");
  });

  it("wraps only quote-leading paragraphs in mixed content", () => {
    const input = "Intro<p>> Quote one<p>Middle<p>&gt; Quote two<p>Tail";
    const output = formatCommentText(input);

    const blocks = getQuoteBlocks(output);
    expect(blocks.length).toBe(2);
    expect(blocks[0]?.textContent).toContain("Quote one");
    expect(blocks[1]?.textContent).toContain("Quote two");

    const body = parseHtml(output);
    expect(body.textContent).toContain("Intro");
    expect(body.textContent).toContain("Middle");
    expect(body.textContent).toContain("Tail");
  });

  it("does not mix up code blocks", () => {
    // HN code blocks: <pre><code>...</code></pre>
    const input = "<pre><code>> not a quote</code></pre>";
    // Our logic splits by <p>, so if this is one block, it shouldn't split inside pre.
    // However, if the user starts a line with > inside a paragraph that is just text, it triggers.
    // If it starts with <pre>, then trimmed it starts with <.
    const output = formatCommentText(input);
    expect(output).not.toContain("border-l-4");
    expect(output).toBe(input);
  });

  it("removes common indentation from code blocks", () => {
    const input = `<pre><code>    line 1
    line 2
      indented line 3</code></pre>`;

    // We expect the 4 spaces to be removed from line 1 and 2, and 4 spaces from line 3 (leaving 2)
    const expected = `<pre><code>line 1
line 2
  indented line 3</code></pre>`;

    const output = formatCommentText(input);
    // Normalize newlines for comparison just in case
    expect(output.replace(/\n/g, "")).toBe(expected.replace(/\n/g, ""));
  });

  it("removes tab indentation from code blocks", () => {
    const output = formatCommentText(
      "<pre><code>\tLine 1\n\tLine 2</code></pre>"
    );
    expect(output).toBe("<pre><code>Line 1\nLine 2</code></pre>");
  });
});
