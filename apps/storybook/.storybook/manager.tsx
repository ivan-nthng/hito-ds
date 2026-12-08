import React from "react";
import { create } from "storybook/theming";
addons.setConfig({ layoutCustomisations: { showPanel: (state, defaultValue) => state.storyId === "hito-welcome--overview" ? false : defaultValue }, theme: create({ base: "light", brandTitle: "Hito DS", brandUrl: "/", brandTarget: "_top", brandImage: "./hito-wordmark-manager.svg", colorPrimary: "#111827", colorSecondary: "#375dcc" }) });
import { Button, TooltipLinkList, WithTooltip } from "storybook/internal/components";
import { addons, types, useParameter } from "storybook/manager-api";

type FigmaReference = {
  label: string;
  url: string;
  related?: { exportName: string; label: string; url: string }[];
};

function FigmaReferenceAnchor({ children, ...props }: React.ComponentProps<"a">) {
  return <a {...props} target="_blank" rel="noopener noreferrer">{children}</a>;
}

function FigmaLink() {
  const reference = useParameter<FigmaReference | undefined>("figma");

  if (!reference || !reference.url.startsWith("https://www.figma.com/")) return null;

  const links = [reference, ...(reference.related ?? [])].filter(link => link.url.startsWith("https://www.figma.com/")).filter((link, index, all) => all.findIndex(other => other.url === link.url) === index);
  if (links.length > 1) return (
    <WithTooltip trigger="click" closeOnOutsideClick placement="bottom" tooltip={
      <TooltipLinkList
        links={links.map(link => ({ id: link.url, title: link.label, href: link.url }))}
        LinkWrapper={FigmaReferenceAnchor}
      />
    }>
      <Button variant="ghost" size="small" ariaLabel="Figma component references">Figma</Button>
    </WithTooltip>
  );
  return (
    <Button
      asChild
      variant="ghost"
      size="small"
      ariaLabel={`${reference.label} (opens in a new tab)`}
    >
      <a href={reference.url} target="_blank" rel="noopener noreferrer">
        Figma
      </a>
    </Button>
  );
}

addons.register("hito/figma-reference", () => {
  addons.add("hito/figma-reference/link", {
    type: types.TOOL,
    title: "Figma",
    match: ({ viewMode }) => viewMode === "story" || viewMode === "docs",
    render: FigmaLink,
  });
});
