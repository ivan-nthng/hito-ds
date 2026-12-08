"use client";

import { createElement, useCallback, type HTMLAttributes, type Ref } from "react";
import { attachTintHost, tintPaintMarker, tintSlotProp, type TintSlot } from "../../theme-tint-membership";
import { registerStandardTintBoundary } from "../../theme-tint-boundary";
import { classNames } from "../class-names";
import styles from "./Surface.module.css";

export type SurfaceElement = "article" | "aside" | "div" | "section";

export type SurfaceProps = HTMLAttributes<HTMLElement> & {
  as?: SurfaceElement;
  ref?: Ref<HTMLElement>;
  /** Give custom content an opaque standard backdrop inside a tinted surface. */
  tintBoundary?: "standard";
};

export function Surface(input: SurfaceProps) {
  const { as = "div", className, ref, tintBoundary, [tintSlotProp]: tintSlot, ...props } =
    input as SurfaceProps & { [tintSlotProp]?: TintSlot };
  const standard = tintBoundary === "standard";
  const attachBoundary = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    const cleanupRef = typeof ref === "function" ? ref(node) : undefined;
    if (ref && typeof ref !== "function") ref.current = node;
    const unregister = standard ? registerStandardTintBoundary(node) : undefined;
    const unregisterTint = attachTintHost(tintSlot, node);
    return () => {
      unregisterTint?.();
      unregister?.();
      if (typeof cleanupRef === "function") cleanupRef();
      else if (typeof ref === "function") ref(null);
      else if (ref) ref.current = null;
    };
  }, [ref, standard, tintSlot]);

  return createElement(as, {
    ...props,
    className: classNames(styles.root, className),
    "data-hito-standard-tint-boundary": standard ? "" : undefined,
    [tintPaintMarker]: undefined,
    ref: standard || tintSlot ? attachBoundary : ref,
  });
}
