"use client";

import { useFieldFocusRef } from "../input-frame/focus-navigation";


import "../../focus-navigation";

import { useCallback, useImperativeHandle, useLayoutEffect, useRef, type ButtonHTMLAttributes, type Ref } from "react";
import { registerStatusBadge, statusBadgePaintMarker } from "../../theme-status";
import { Icon } from "../Icon/Icon";
import type { IconName } from "../Icon/icon-catalog";
import { Spinner } from "../Spinner/Spinner";
import styles from "./StatusBadge.module.css";

type StatusBadgeAppearance = {
  /** Localized status text; retained in the accessibility tree when collapsed. */
  label: string;
  icon: IconName;
  variant?: "solid" | "soft";
  intent?: "neutral" | "info" | "success" | "warning" | "destructive";
  size?: "sm" | "md";
  /** Presentation only. The caller owns expansion and status announcements. */
  collapsed?: boolean;
};
export type StatusBadgeProps = StatusBadgeAppearance & (
  | { as?: "span" }
  | ({ as: "button"; ref?: Ref<HTMLButtonElement>; pending?: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "size">)
);

function hiddenPaint(style: CSSStyleDeclaration) {
  return style.visibility !== "visible" || style.opacity !== "1" || style.filter !== "none" ||
    style.backdropFilter !== "none" || style.maskImage !== "none" || style.clipPath !== "none" ||
    style.mixBlendMode !== "normal" || style.contentVisibility === "hidden" ||
    (style.clip !== "auto" && style.clip !== "");
}

function readBadgeCue(node: HTMLElement, clip: HTMLSpanElement, label: HTMLSpanElement, interactive: boolean) {
  const document = node.ownerDocument, root = document.documentElement, view = document.defaultView;
  if (!view || !node.closest("main") || node.closest('dialog,[role="dialog"],[role="menu"],[popover]') ||
      node.getRootNode() !== document || view.matchMedia("(forced-colors: active)").matches) return;
  const style = view.getComputedStyle(node), rootStyle = view.getComputedStyle(root);
  const labelStyle = view.getComputedStyle(label);
  const textFill = labelStyle.getPropertyValue("-webkit-text-fill-color");
  if (style.colorScheme !== rootStyle.colorScheme || hiddenPaint(rootStyle) ||
      hiddenPaint(view.getComputedStyle(clip)) || hiddenPaint(labelStyle) ||
      !label.textContent?.trim() || labelStyle.color !== style.color ||
      (textFill && textFill !== labelStyle.color)) return;
  const range = document.createRange();
  range.selectNodeContents(label);
  const text = range.getBoundingClientRect(), box = node.getBoundingClientRect(), clipBox = clip.getBoundingClientRect();
  const labelBox = label.getBoundingClientRect();
  // A sliver of a clipped label cannot serve as the status cue.
  const tolerance = 0.5;
  if (text.width <= 0 || text.height <= 0 ||
      [box, clipBox, labelBox].some(rect => text.left < rect.left - tolerance || text.right > rect.right + tolerance ||
        text.top < rect.top - tolerance || text.bottom > rect.bottom + tolerance)) return;
  const reach = interactive ? 4 : 0;
  const covers = (parent: DOMRect) => box.left - reach >= parent.left && box.right + reach <= parent.right &&
    box.top - reach >= parent.top && box.bottom + reach <= parent.bottom;
  let parentPaint: string | undefined;
  for (let ancestor: HTMLElement | null = node; ancestor && ancestor !== root; ancestor = ancestor.parentElement) {
    const paint = view.getComputedStyle(ancestor);
    if (ancestor.hasAttribute("data-hito-theme") || ancestor.hasAttribute("data-hito-color-scheme") ||
        hiddenPaint(paint) || paint.backgroundImage !== "none") return;
    if (ancestor !== node) {
      const clips = /hidden|clip|auto|scroll/.test(`${paint.overflowX} ${paint.overflowY}`);
      if (clips && !covers(ancestor.getBoundingClientRect())) return;
      if (!parentPaint && paint.backgroundColor !== "rgba(0, 0, 0, 0)") {
        if (!covers(ancestor.getBoundingClientRect())) return;
        parentPaint = paint.backgroundColor;
      }
    }
  }
  if (!parentPaint) return;
  if (!interactive) return { parentPaint, focusPaint: "" };
  const focused = (node.ownerDocument.documentElement.hasAttribute("data-hito-keyboard-navigation") && node.matches(":focus"));
  if (style.getPropertyValue("--focus-indicator-width").trim() !== "2px" ||
      style.getPropertyValue("--focus-indicator-offset").trim() !== "2px" ||
      (focused && (style.outlineWidth !== "2px" || style.outlineOffset !== "2px"))) return;
  const probe = document.createElement("span");
  probe.hidden = true;
  probe.style.setProperty("color", "var(--focus-indicator-color)", "important");
  node.append(probe);
  const focusPaint = focused ? style.outlineColor : view.getComputedStyle(probe).color;
  probe.remove();
  return { parentPaint, focusPaint };
}

export function StatusBadge({ label, icon, variant = "soft", intent = "neutral", size = "md", collapsed = false, ...props }: StatusBadgeProps) {
  const pending = props.as === "button" && props.pending;
  const interactive = props.as === "button";
  const buttonRef = props.as === "button" ? props.ref : undefined;
  const host = useRef<HTMLElement | null>(null);
  const clip = useRef<HTMLSpanElement>(null);
  const labelNode = useRef<HTMLSpanElement>(null);
  const setHost = useFieldFocusRef(host);
  useImperativeHandle(buttonRef, () => host.current as HTMLButtonElement, [interactive]);
  useLayoutEffect(() => {
    const node = host.current, clipNode = clip.current, text = labelNode.current;
    if (!node || !clipNode || !text || collapsed || pending || (intent !== "success" && intent !== "destructive")) return;
    const view = node.ownerDocument.defaultView;
    if (!view?.MutationObserver || !view.ResizeObserver) return;
    const registration = registerStatusBadge({
      node, label: text, variant, family: intent, host: interactive ? "button" : "span",
      cue: () => readBadgeCue(node, clipNode, text, interactive),
    });
    const refresh = registration.refresh;
    const observer = new view.MutationObserver(records => {
      if (records.some(({target, attributeName}) => {
        if (target !== node) return true;
        if (attributeName === "style") return !registration.ownsStyleMutation();
        if (attributeName === statusBadgePaintMarker) return !registration.ownsMarkerMutation();
        return true;
      })) refresh();
    });
    const sizes = new view.ResizeObserver(refresh);
    for (let parent: HTMLElement | null = node; parent; parent = parent.parentElement) {
      observer.observe(parent, { attributes: true, attributeFilter: [
        "style", "class", "hidden", "disabled", "aria-disabled", "aria-expanded", "aria-busy", "data-hito-theme", "data-hito-color-scheme", "data-hito-keyboard-navigation",
        "data-collapsed", "data-intent", "data-variant", statusBadgePaintMarker,
      ] });
    }
    observer.observe(clipNode, { attributes: true, characterData: true, childList: true, subtree: true });
    sizes.observe(node);
    sizes.observe(clipNode);
    const forced = view.matchMedia("(forced-colors: active)");
    forced.addEventListener("change", refresh);
    node.addEventListener("focus", refresh);
    node.addEventListener("blur", refresh);
    clipNode.addEventListener("transitionend", refresh);
    return () => {
      observer.disconnect();
      sizes.disconnect();
      forced.removeEventListener("change", refresh);
      node.removeEventListener("focus", refresh);
      node.removeEventListener("blur", refresh);
      clipNode.removeEventListener("transitionend", refresh);
      registration.cleanup();
    };
  }, [collapsed, pending, interactive, intent, variant]);
  const content = <>
    {pending ? <Spinner size={size} /> : <Icon name={icon} size={size}/>}
    <span className={styles.labelClip} ref={clip}><span className={styles.badgeLabel} ref={labelNode}>{label}</span></span>
    {props.as === "button" ? <Icon name="arrows/compact/down" size={size} /> : null}
  </>;
  const appearance = { "data-status-badge": "", "data-variant": variant, "data-intent": intent, "data-size": size, "data-collapsed": collapsed, title: label };
  if (props.as === "button") {
    const { as: Element, pending, className, disabled, ...button } = props;
    return <Element {...button} {...appearance} {...{ [statusBadgePaintMarker]: undefined }} ref={setHost} type={button.type ?? "button"} disabled={disabled || pending || undefined}
      aria-busy={pending || undefined} data-interactive="" className={[styles.badge, className].filter(Boolean).join(" ")}>{content}</Element>;
  }
  return <span {...appearance} ref={setHost} className={styles.badge}>{content}</span>;
}
