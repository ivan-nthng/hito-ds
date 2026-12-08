import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Tabs, type TabsItem } from "./Tabs";

const items: TabsItem[] = [
  { id: "first", label: "First", content: <input aria-label="Draft" defaultValue="Keep me" /> },
  { id: "second", label: "Second", content: "Second panel" },
  { id: "disabled", label: "Unavailable", disabled: true, content: null },
];

describe("Tabs public contract", () => {
  it("requests selection while the caller retains control and panel drafts remain mounted", () => {
    const onValueChange = vi.fn();
    const view = (value: string) => <Tabs items={items} value={value} onValueChange={onValueChange} label="Sections" />;
    const { rerender } = render(view("first"));
    const draft = screen.getByRole("textbox");
    fireEvent.change(draft, { target: { value: "Changed draft" } });
    fireEvent.click(screen.getByRole("tab", { name: "Second" }));
    expect(onValueChange.mock.calls).toEqual([["second"]]);
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("First");
    rerender(view("second"));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(draft.isConnected).toBe(true);
    rerender(view("first"));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("Changed draft");
  });

  it("forwards native root attributes and does not select disabled items", () => {
    const onValueChange = vi.fn();
    const { container } = render(<Tabs items={items} value="first" onValueChange={onValueChange} label="Sections" id="sections" dir="rtl" className="consumer" />);
    expect(container.firstElementChild?.id).toBe("sections");
    expect(container.firstElementChild?.getAttribute("dir")).toBe("rtl");
    expect(container.firstElementChild?.classList.contains("consumer")).toBe(true);
    fireEvent.click(screen.getByRole("tab", { name: "Unavailable" }));
    expect(onValueChange).not.toHaveBeenCalled();
  });
});


it("retains visible formatted counts and caller count context in computed tab names", () => {
  const { rerender } = render(<Tabs items={[{id:"count",label:"Activity",count:{display:"1,248",label:"1,248 items"},content:"Panel"}]} value="count" onValueChange={vi.fn()} label="Sections" />);
  expect(screen.getByRole("tab", {name:"Activity 1,248 items",exact:true})).toBeTruthy();
  rerender(<Tabs items={[{id:"count",label:"Activity",count:{display:"1.2k",label:"1,248 items"},content:"Panel"}]} value="count" onValueChange={vi.fn()} label="Sections" />);
  expect(screen.getByRole("tab", {name:"Activity 1.2k (1,248 items)",exact:true})).toBeTruthy();
  rerender(<Tabs items={[{id:"count",label:"Arquivos",count:{display:"0",label:"0 itens"},content:"Painel"}]} value="count" onValueChange={vi.fn()} label="Seções" />);
  expect(screen.getByRole("tab", {name:"Arquivos 0 itens",exact:true})).toBeTruthy();
});
