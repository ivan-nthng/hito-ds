import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ServiceSwitcher, type ServiceSwitcherProps } from "../index";

const props: ServiceSwitcherProps = { label: "Platform Admin", menuLabel: "Switch service", artwork: { src: "/admin.png" },
  open: false, onOpenChange: () => {}, items: [{ id: "hub", label: "Hub" }], onAction: () => {} };

describe("ServiceSwitcher", () => {
  it.each([false, true])("forwards one named native trigger and ref, compact=%s", compact => {
    const ref = createRef<HTMLButtonElement>(), change = vi.fn();
    const { container } = render(<ServiceSwitcher {...props} compact={compact} ref={ref} onOpenChange={change} />);
    const button = screen.getByRole("button", { name: props.label });
    expect(ref.current).toBe(button); expect(container.querySelectorAll("button")).toHaveLength(1);
    expect(button.querySelector("a,button,input")).toBeNull();
    expect(button.getAttribute("aria-haspopup")).toBe("menu"); expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.querySelector("img")?.alt).toBe("");
    expect(container.querySelector('[data-icon-name="arrows/compact/down"]')).not.toBeNull();
    expect(screen.getByText(props.label, {selector:"span"}).parentElement?.getAttribute("aria-hidden")).toBe("true");
    expect(button.textContent).toBe("");
    fireEvent.click(button); expect(change).toHaveBeenCalledExactlyOnceWith(true, "trigger");
    if (compact) expect(button.getAttribute("aria-describedby")).toBe(screen.getByRole("tooltip", { hidden: true }).id);
  });
  it("keeps disabled activation native", () => {
    const change = vi.fn(); render(<ServiceSwitcher {...props} compact disabled onOpenChange={change} />);
    fireEvent.click(screen.getByRole("button", { name: props.label })); expect(change).not.toHaveBeenCalled();
  });
  it("requires a meaningful name and delegates command validation to Menu", () => {
    expect(() => render(<ServiceSwitcher {...props} label=" " />)).toThrow("service label");
    expect(() => render(<ServiceSwitcher {...props} items={[]} />)).toThrow("labelled commands");
  });
  it("retains decorative chrome through reversal without adding controls or losing the named forwarded trigger", () => {
    const ref = createRef<HTMLButtonElement>(), view = render(<ServiceSwitcher {...props} ref={ref}/>);
    const label = screen.getByText(props.label, {selector:"span"}), chevron = view.container.querySelector('[data-icon-name="arrows/compact/down"]');
    for (const compact of [true, false, true, false]) {
      view.rerender(<ServiceSwitcher {...props} compact={compact} ref={ref}/>);
      expect(screen.getByText(props.label, {selector:"span"})).toBe(label);
      expect(view.container.querySelector('[data-icon-name="arrows/compact/down"]')).toBe(chevron);
      expect(ref.current).toBe(screen.getByRole("button", { name: props.label }));
      expect(view.container.querySelectorAll("button")).toHaveLength(1);
      expect(view.container.querySelector("input,button button")).toBeNull();
    }
  });

});
