import { describe, expect, it } from "vitest";
import { observeFocusNavigation } from "./focus-navigation";

const attribute = "data-hito-keyboard-navigation";

describe("Tab-only focus navigation", () => {
  it("ignores autofocus and typing, enables Tab and Shift+Tab, resets on pointer", () => {
    const doc = document.implementation.createHTMLDocument();
    const detach = observeFocusNavigation(doc);
    const heading = doc.createElement("h2");
    heading.tabIndex = -1;
    doc.body.append(heading);
    heading.focus();
    expect(doc.documentElement.hasAttribute(attribute)).toBe(false);
    for (const key of ["a", "Enter", "ArrowDown", "Escape", "Shift", "Alt", "Control", "Meta"]) {
      doc.dispatchEvent(new KeyboardEvent("keydown", { key }));
      expect(doc.documentElement.hasAttribute(attribute)).toBe(false);
    }
    for (const modifier of ["altKey", "ctrlKey", "metaKey"]) {
      doc.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", [modifier]: true }));
      expect(doc.documentElement.hasAttribute(attribute)).toBe(false);
    }
    for (const shiftKey of [false, true]) {
      doc.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey }));
      expect(doc.documentElement.hasAttribute(attribute)).toBe(true);
      doc.dispatchEvent(new Event("pointerdown"));
      expect(doc.documentElement.hasAttribute(attribute)).toBe(false);
    }
    doc.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
    heading.focus();
    expect(doc.documentElement.hasAttribute(attribute)).toBe(true);
    doc.dispatchEvent(new Event("touchstart"));
    expect(doc.documentElement.hasAttribute(attribute)).toBe(false);
    detach();
  });

  it("isolates documents and keeps listeners until the final subscriber detaches", () => {
    const first = document.implementation.createHTMLDocument();
    const second = document.implementation.createHTMLDocument();
    const detachFirst = observeFocusNavigation(first);
    const detachAgain = observeFocusNavigation(first);
    const detachSecond = observeFocusNavigation(second);
    detachFirst();
    first.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
    expect(first.documentElement.hasAttribute(attribute)).toBe(true);
    expect(second.documentElement.hasAttribute(attribute)).toBe(false);
    detachAgain();
    expect(first.documentElement.hasAttribute(attribute)).toBe(false);
    first.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
    expect(first.documentElement.hasAttribute(attribute)).toBe(false);
    detachSecond();
  });
});
