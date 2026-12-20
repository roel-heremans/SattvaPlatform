// Checks how a page looks at several widths and text sizes, and saves pictures for a person to see.
// Overlap is only checked between buttons, links and boxes to fill in: text or a picture under
// something else isn't noticed here.
import assert from "node:assert/strict";
import path from "node:path";
import { RESULTS } from "./site-server.js";

const SMALLEST_TEXT = 18;
const SMALLEST_BUTTON = 48;

/** Doubles the size of all text, as people can in their browser's or phone's settings. */
function doubleText() {
  const all = [...document.querySelectorAll("body, body *")];
  const sizes = all.map((element) => parseFloat(getComputedStyle(element).fontSize));
  all.forEach((element, i) => { element.style.fontSize = `${sizes[i] * 2}px`; });
}

/** What is wrong with the layout, as sentences. Runs in the page. */
function findProblems({ smallestText, smallestButton }) {
  const problems = [];
  const name = (element) => `<${element.tagName.toLowerCase()}${element.id && `#${element.id}`}> "${(element.innerText || element.value || element.getAttribute("aria-label") || "").slice(0, 40)}"`;
  const shown = (element) => element.checkVisibility() && !element.closest(".skip-link");
  const extra = document.documentElement.scrollWidth - innerWidth;
  if (extra > 0) problems.push(`the page scrolls ${extra}px sideways`);

  const skipLink = document.querySelector(".skip-link");
  // Closer to the edge than 1px can leave a thin line.
  if (document.activeElement !== skipLink && skipLink.getBoundingClientRect().bottom > -1) {
    problems.push("the skip link shows without focus");
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { data, parentElement: parent } = walker.currentNode;
    if (!data.trim() || !shown(parent)) continue;
    const size = parseFloat(getComputedStyle(parent).fontSize);
    if (size < smallestText) problems.push(`${name(parent)} has ${size}px text`);
    const range = document.createRange();
    range.selectNodeContents(walker.currentNode);
    for (const { left, right } of range.getClientRects()) {
      if (left < -1 || right > innerWidth + 1) problems.push(`text of ${name(parent)} goes outside the page`);
    }
    const button = parent.closest(".btn");
    const inner = range.getBoundingClientRect();
    const outer = button?.getBoundingClientRect();
    if (outer && (inner.left < outer.left || inner.right > outer.right || inner.top < outer.top - 1 || inner.bottom > outer.bottom + 1)) {
      problems.push(`text of ${name(button)} goes outside the button`);
    }
  }

  const controls = [...document.querySelectorAll("a, button, input, textarea, iframe")].filter(shown);
  for (const control of controls) {
    const { width, height } = control.getBoundingClientRect();
    if (width < 1 || height < 1) problems.push(`${name(control)} has no size`);
    if (control.matches("button, .btn") && height < smallestButton) problems.push(`${name(control)} is only ${height}px high`);
  }
  // A link in running text can span lines, so its separate pieces count.
  const pieces = controls.flatMap((control) => [...control.getClientRects()].map((box) => ({ control, box })));
  pieces.forEach((one, i) => pieces.slice(i + 1).forEach((two) => {
    if (one.control === two.control) return;
    const across = Math.min(one.box.right, two.box.right) - Math.max(one.box.left, two.box.left);
    const down = Math.min(one.box.bottom, two.box.bottom) - Math.max(one.box.top, two.box.top);
    if (across > 1 && down > 1) problems.push(`${name(one.control)} and ${name(two.control)} overlap`);
  }));
  return [...new Set(problems)];
}

const LOOKS = [
  { width: 320, large: false }, // also what 1280px at 400% zoom gives
  { width: 390, large: false },
  { width: 390, large: true },
  { width: 640, large: false }, // 1280px at 200% zoom
  { width: 1280, large: false },
  { width: 1280, large: true },
];

/** Looks at the page as it is now in all sizes. Pictures: look-<name>-<width>[-large].png */
export async function checkLayout(tab, name) {
  const { page } = tab;
  const before = page.viewportSize();
  const problems = [];
  tab.note(`layout of ${name}`);
  for (const { width, large } of LOOKS) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    if (large) await page.evaluate(doubleText);
    // Pictures further down only load when they come near.
    await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((image) => {
      image.loading = "eager";
      return image.decode().catch(() => {});
    })]));
    const label = `${name}-${width}${large ? "-large" : ""}`;
    await page.screenshot({ path: path.join(RESULTS, `look-${label}.png`), fullPage: true });
    problems.push(...(await page.evaluate(findProblems, { smallestText: SMALLEST_TEXT, smallestButton: SMALLEST_BUTTON }))
      .map((problem) => `${label}: ${problem}`));
    if (large) await page.evaluate(() => document.querySelectorAll("[style]").forEach((element) => { element.style.fontSize = ""; }));
  }
  await page.setViewportSize(before);
  assert.deepEqual(problems, []);
}
