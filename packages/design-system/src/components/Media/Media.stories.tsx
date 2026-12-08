import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { CSSProperties } from "react";
import { expect } from "storybook/test";
import { Dot, Live, MediaActionLink, MediaFooter, RoundControl, RoundPlayButton } from "./Media";
const meta = { title: "Components/Media/Media helpers", component: Live, parameters: { figma: {"label":"Live in Hito Figma","url":"https://www.figma.com/design/WzxP3PfefGcN1dGdelGtHI/Hito-Design-System?node-id=13352-1363","related":[{"exportName":"Dot","label":"Dot in Hito Figma","url":"https://www.figma.com/design/WzxP3PfefGcN1dGdelGtHI/Hito-Design-System?node-id=13352-1361"},{"exportName":"RoundControl","label":"RoundControl in Hito Figma","url":"https://www.figma.com/design/WzxP3PfefGcN1dGdelGtHI/Hito-Design-System?node-id=11420-1016"},{"exportName":"RoundPlayButton","label":"RoundPlayButton in Hito Figma","url":"https://www.figma.com/design/WzxP3PfefGcN1dGdelGtHI/Hito-Design-System?node-id=11420-1103"},{"exportName":"MediaActionLink","label":"MediaActionLink in Hito Figma","url":"https://www.figma.com/design/WzxP3PfefGcN1dGdelGtHI/Hito-Design-System?node-id=13352-1366"},{"exportName":"MediaFooter","label":"MediaFooter in Hito Figma","url":"https://www.figma.com/design/WzxP3PfefGcN1dGdelGtHI/Hito-Design-System?node-id=13352-1371"}]}, layout: "centered" }, tags: ["test"] } satisfies Meta<typeof Live>;
export default meta;
type Story = StoryObj<typeof meta>;
export const LiveStatus: Story = {};
export const RoundButton: Story = { render: () => <RoundControl icon="controls/play" aria-label="Play" /> };
export const RoundPlay: Story = { render: () => <RoundPlayButton aria-label="Play" /> };

export const CoreDefaultsAndOverrides: Story = {
  name: "Core defaults and caller overrides",
  tags: ["context-matrix"],
  render: () => <div style={{ display: "grid", gap: 32 }}>
    {[false, true].map(overridden => <div key={String(overridden)} data-h60-media={overridden ? "override" : "default"}
      style={overridden ? { "--media-dot-size": "10px", "--media-live-dot-size": "8px", "--media-live-dim": "0.2", "--media-live-cycle": "3s", "--media-live-easing": "linear", "--media-body-inset": "20px" } as CSSProperties : undefined}>
      <Dot data-h60-dot /> <Live /> <RoundPlayButton aria-label={overridden ? "Override play" : "Default play"} />
      <MediaFooter data-h60-footer><MediaActionLink href="#media-proof">Explore</MediaActionLink></MediaFooter>
    </div>)}
  </div>,
  play: async ({ canvasElement }) => {
    for (const overridden of [false, true]) {
      const root = canvasElement.querySelector(`[data-h60-media="${overridden ? "override" : "default"}"]`)!;
      const dot = root.querySelector("[data-h60-dot]")!;
      const live = root.querySelector("[data-live-dot]")!;
      const footer = root.querySelector("[data-h60-footer]")!.lastElementChild!;
      expect(getComputedStyle(dot).width).toBe(overridden ? "10px" : "4px");
      expect(getComputedStyle(live).width).toBe(overridden ? "8px" : "6px");
      expect(getComputedStyle(footer).paddingBottom).toBe(overridden ? "20px" : matchMedia("(max-width: 64rem)").matches ? "16px" : "12px");
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        expect(live.getAnimations()).toHaveLength(0); expect(getComputedStyle(live).opacity).toBe("1");
      } else {
        const animations = live.getAnimations(); expect(animations).toHaveLength(1);
        const animation = animations[0]; const duration = Number(animation.effect!.getTiming().duration);
        expect(duration).toBe(overridden ? 3000 : 1920);
        expect(getComputedStyle(live).animationTimingFunction).toBe(overridden ? "linear" : "cubic-bezier(0.2, 0, 0, 1)");
        animation.pause(); animation.currentTime = duration / 2;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        expect(Number(getComputedStyle(live).opacity)).toBeCloseTo(overridden ? 0.2 : 0.45, 5);
      }
    }
  },
};
