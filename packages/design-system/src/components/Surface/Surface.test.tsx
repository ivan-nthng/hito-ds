import { createRef } from "react";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { readStandardTintBoundary } from "../../theme-tint-boundary";
import { Surface } from "./Surface";

const marker = "data-hito-standard-tint-boundary";

describe("Surface tint boundary", () => {
  it("forwards the tag, HTML props, children and the caller ref", () => {
    const ref = createRef<HTMLElement>();
    const view = render(<Surface as="article" id="surface" className="caller" ref={ref} tintBoundary="standard">Details</Surface>);
    const node = view.getByRole("article");
    expect(node.id).toBe("surface");
    expect(node.classList.contains("caller")).toBe(true);
    expect(node.textContent).toBe("Details");
    expect(node.hasAttribute(marker)).toBe(true);
    expect(ref.current).toBe(node);
    view.rerender(<Surface as="article" ref={ref}>Details</Surface>);
    expect(ref.current).toBe(node);
    expect(node.hasAttribute(marker)).toBe(false);
    node.setAttribute(marker, "");
    expect(readStandardTintBoundary(node, "light")).toEqual({ ok: false, reason: "ownership" });
    view.unmount();
    expect(ref.current).toBe(null);
  });

  it("owns the marker and preserves callback cleanup when replacing the host", () => {
    const cleanup = vi.fn();
    const ref = vi.fn(() => cleanup);
    const view = render(<Surface as="section" aria-label="Boundary" ref={ref} tintBoundary="standard" />);
    const original = view.getByRole("region");
    expect(ref).toHaveBeenCalledWith(original);
    view.rerender(<Surface as="aside" ref={ref} tintBoundary="standard" />);
    const replacement = view.getByRole("complementary");
    expect(ref).toHaveBeenLastCalledWith(replacement);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(readStandardTintBoundary(original, "light")).toEqual({ ok: false, reason: "ownership" });
    view.rerender(<Surface as="aside" ref={ref} data-hito-standard-tint-boundary="" />);
    expect(replacement.hasAttribute(marker)).toBe(false);
    expect(cleanup).toHaveBeenCalledTimes(2);
  });
});
