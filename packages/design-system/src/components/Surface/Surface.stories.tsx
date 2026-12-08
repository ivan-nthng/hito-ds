import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { Card } from "../Card/Card";
import { Separator } from "../Separator/Separator";
import { Text } from "../Text/Text";
import { Surface } from "./Surface";
import styles from "./Surface.stories.module.css";

const meta = {
  id: "foundations-structure-surface",
  title: "Components/Primitives/Surface",
  component: Surface,
  tags: ["test"],
  parameters: {
    layout: "centered",
    figma: {"label":"Surface in Hito Figma","url":"https://www.figma.com/design/WzxP3PfefGcN1dGdelGtHI/Hito-Design-System?node-id=8228-3"},
  },
} satisfies Meta<typeof Surface>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Surface
      as="section"
      aria-labelledby="surface-title"
      className={styles.surface}
    >
      <Text as="h2" id="surface-title" variant="heading-sm">
        Operational summary
      </Text>
      <Separator decorative />
      <Text variant="body-base">
        A neutral surface groups related content without owning product meaning.
      </Text>
    </Surface>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toBeVisible();
    await expect(canvas.getByRole("heading", { level: 2 })).toBeVisible();
  },
};

export const StandardTintBoundary: Story = {
  render: () => (
    <div className={styles.boundaryExample} data-hito-theme="neutral" data-hito-color-scheme="dark">
      <Card elevation="raised" aria-label="Tinted card">
        <Surface as="section" tintBoundary="standard" aria-label="Standard backdrop" className={styles.boundary}>
          <p className={styles.caption}>Caption over the standard backdrop</p>
          <Surface as="section" tintBoundary="standard" aria-label="Nested light backdrop" data-hito-color-scheme="light" />
        </Surface>
      </Card>
      <Card elevation="raised" aria-label="Adjacent tinted card">Adjacent tinted content</Card>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Standard backdrop" })).toHaveStyle({ backgroundColor: "rgb(32, 30, 35)" });
    await expect(canvas.getByRole("region", { name: "Nested light backdrop" })).toHaveStyle({ backgroundColor: "rgb(255, 255, 255)" });
    await expect(canvas.getByLabelText("Adjacent tinted card")).toHaveStyle({ backgroundColor: "rgb(61, 61, 72)" });
  },
};
