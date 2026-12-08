import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import { Text } from "../Text/Text";
import { CalendarGrid, type CalendarGridProps } from "./CalendarGrid";
import styles from "./CalendarGrid.stories.module.css";

function StatefulGrid({ month: initialMonth, selection: initialSelection, onDaySelect, ...props }: CalendarGridProps) {
  const [month, setMonth] = useState(initialMonth);
  const [selection, setSelection] = useState(initialSelection);
  return (
    <CalendarGrid
      {...props}
      month={month}
      onDaySelect={(day) => {
        setSelection({ kind: "day", day });
        onDaySelect(day);
      }}
      onMonthChange={setMonth}
      selection={selection}
    />
  );
}

function RangeGrid(props: CalendarGridProps) {
  const [month, setMonth] = useState(props.month);
  return <CalendarGrid {...props} month={month} onMonthChange={setMonth} />;
}

const meta = {
  id: "internal-calendar-grid",
  title: "Internal/Date/CalendarGrid",
  component: CalendarGrid,
  tags: ["test"],
  args: {
    density: "regular",
    locale: "en",
    month: "2026-09",
    onDaySelect: () => {},
    onMonthChange: () => {},
    selection: { kind: "day", day: "2026-09-24" },
    todayDay: "2026-09-19",
    unavailableDays: { "2026-09-22": { reason: "Date unavailable" } },
  },
  argTypes: {
    density: { control: "inline-radio", options: ["regular", "compact", "mobile"] },
    locale: { control: "inline-radio", options: ["en", "pt"] },
    month: { control: "text" },
    selection: { control: "object" },
    todayDay: { control: "text" },
    minDay: { control: "text" },
    maxDay: { control: "text" },
    unavailableDays: { control: "object" },
    onDaySelect: { control: false },
    onMonthChange: { control: false },
    onHeadingClick: { control: false },
  },
  parameters: { layout: "fullscreen", figma: { label: "Calendar composition in Figma", url: "https://www.figma.com/design/WzxP3PfefGcN1dGdelGtHI/hito-DS-0.1.0?node-id=9080-653" } },
} satisfies Meta<CalendarGridProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  render: (args) => (
    <main className={styles.page}>
      <Text as="h1" variant="heading-lg">CalendarGrid</Text>
      <Text className={styles.secondary} variant="body-base">
        Internal one-month grid. Arrow keys move by day or week; Page Up and Down move by month.
      </Text>
      <div className={styles.measure}>
        <StatefulGrid key={`${args.locale}:${args.month}`} {...args} />
      </div>
    </main>
  ),
  play: async ({ canvas }) => {
    const selected = canvas.getByRole("button", { name: /September 24, 2026, Selected/ });
    await userEvent.click(selected);
    await userEvent.keyboard("{ArrowRight}");
    await expect(canvas.getByRole("button", { name: "September 25, 2026" })).toHaveFocus();
  },
};

export const RangeAndAvailability: Story = {
  name: "Range and availability",
  parameters: { controls: { disable: true } },
  render: () => (
    <main className={styles.page}>
      <Text as="h1" variant="heading-lg">Range states</Text>
      <div className={styles.measure}>
        <RangeGrid
          locale="en"
          month="2026-09"
          onDaySelect={() => {}}
          onMonthChange={() => {}}
          selection={{ kind: "range", startDay: "2026-09-24", endDay: "2026-09-30" }}
          todayDay="2026-09-19"
          unavailableDays={{ "2026-09-22": { reason: "Date unavailable" } }}
        />
      </div>
    </main>
  ),
  play: async ({ canvas, canvasElement }) => {
    const unavailable = canvas.getByRole("button", { name: /September 22, 2026, Unavailable: Date unavailable/ });
    const outside = canvas.getByRole("heading", { name: "Range states", level: 1 });
    const root = unavailable.closest("section")!;
    const hint = root.querySelector<HTMLParagraphElement>("p[aria-live]")!;
    const reason = "September 22, 2026: Date unavailable";
    const selection = () => Array.from(root.querySelectorAll("td[data-selection]")).map(cell => ({
      day: cell.querySelector("[data-calendar-day]")?.getAttribute("data-calendar-day"),
      selection: cell.getAttribute("data-selection"), selected: cell.getAttribute("aria-selected"),
    }));
    const originalSelection = selection();
    const trace: unknown[] = [];
    let pointer: { x: number; y: number } | undefined;
    const identify = (target: EventTarget | null) => target instanceof HTMLElement
      ? { tag: target.tagName, day: target.getAttribute("data-calendar-day"), label: target.getAttribute("aria-label") } : null;
    const record = (type: string, event?: Event) => {
      if (event instanceof MouseEvent) pointer = { x: event.clientX, y: event.clientY };
      trace.push({ time: performance.now(), type, target: identify(event?.target ?? null),
        relatedTarget: identify(event instanceof FocusEvent || event instanceof MouseEvent ? event.relatedTarget : null),
        connected: unavailable.isConnected, focus: identify(document.activeElement),
        pointer, hovered: unavailable.matches(":hover"), hint: hint.textContent,
      });
    };
    const eventTypes = ["pointerenter", "pointerleave", "mouseenter", "mouseleave", "focusin", "focusout"];
    const listener = (event: Event) => record(event.type, event);
    eventTypes.forEach(type => canvasElement.addEventListener(type, listener, true));
    const observer = new MutationObserver(() => record("hint-mutation"));
    observer.observe(hint, { childList: true, characterData: true, subtree: true });
    try {
      await calendarHover(outside); record("outside-before-hover");
      expect(unavailable.isConnected).toBe(true);
      await expect(unavailable).toHaveAttribute("aria-disabled", "true");
      await calendarHover(unavailable); record("unavailable-hover");
      if (import.meta.env.MODE === "test") {
        expect(unavailable.matches(":hover")).toBe(true);
        expect(pointer).toBeDefined();
        expect(unavailable.contains(document.elementFromPoint(pointer!.x, pointer!.y))).toBe(true);
      }
      await expect(await canvas.findByText(reason)).toBeVisible();
      await calendarHover(outside); record("hover-exit");
      if (import.meta.env.MODE === "test") expect(unavailable.matches(":hover")).toBe(false);
      await waitFor(() => expect(hint.textContent).toBe("\u00a0"));
      const selected = canvas.getByRole("button", { name: /September 24, 2026/ });
      selected.focus(); await expect(selected).toHaveFocus();
      await calendarKeyboard("{ArrowLeft}{ArrowLeft}"); record("keyboard-unavailable");
      await expect(unavailable).toHaveFocus();
      await expect(await canvas.findByText(reason)).toBeVisible();
      await calendarKeyboard("{ArrowRight}"); record("keyboard-available");
      await expect(canvas.getByRole("button", { name: "September 23, 2026" })).toHaveFocus();
      await waitFor(() => expect(hint.textContent).toBe("\u00a0"));
      expect(selection()).toEqual(originalSelection);
    } catch (error) {
      record("failure"); console.error("HDS86_G10_COORDINATION_FAILURE", JSON.stringify(trace));
      throw error;
    } finally {
      observer.disconnect();
      eventTypes.forEach(type => canvasElement.removeEventListener(type, listener, true));
    }
  },
};

export const NarrowPortuguese: Story = {
  name: "Narrow Portuguese",
  parameters: { controls: { disable: true }, viewport: { defaultViewport: "narrow" } },
  render: () => (
    <main className={styles.page}>
      <Text as="h1" variant="heading-lg">Calendário</Text>
      <div className={styles.narrow}>
        <StatefulGrid
          density="mobile"
          locale="pt"
          month="2026-09"
          onDaySelect={() => {}}
          onMonthChange={() => {}}
          selection={{ kind: "day", day: "2026-09-24" }}
          todayDay="2026-09-19"
        />
      </div>
    </main>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("grid", { name: "setembro de 2026" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Próximo mês" })).toBeVisible();
  },
};

async function calendarHover(element: HTMLElement) {
  if (import.meta.env.MODE === "test") { const { userEvent: pointer } = await import("vitest/browser"); await pointer.hover(element); }
  else await userEvent.hover(element);
}
async function calendarKeyboard(keys: string) {
  if (import.meta.env.MODE === "test") { const { userEvent: keyboard } = await import("vitest/browser"); await keyboard.keyboard(keys); }
  else await userEvent.keyboard(keys);
}
