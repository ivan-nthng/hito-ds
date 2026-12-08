"use client";

import { useFieldFocusRef } from "../input-frame/focus-navigation";

import "../../focus-navigation";

import type {
  ButtonHTMLAttributes,
  MouseEvent as ReactMouseEvent,
  ReactNode,
} from "react";
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { attachTintHost, tintSlotProp, type TintSlot } from "../../theme-tint-membership";
import { registerStatusButton, statusPaintMarker } from "../../theme-status";
import { classNames } from "../class-names";
import type { ControlSize } from "../control-size";
import { Icon } from "../Icon/Icon";
import { Spinner } from "../Spinner/Spinner";
import type { IconName } from "../Icon/icon-catalog";
import { contrastRatio } from "../../../tokens/validation-helpers.mjs";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "soft" | "ghost";
export type ButtonIntent = "neutral" | "accent" | "info" | "success" | "warning" | "destructive";
export type ButtonSize = ControlSize;
export type ButtonWidth = "content" | "full";

type ButtonTextContent = {
  children: ReactNode;
  icon?: never;
  leadingIcon?: IconName;
  trailingIcon?: IconName;
};

type ButtonIconContent = {
  "aria-label": string;
  children?: never;
  icon: IconName;
  leadingIcon?: never;
  trailingIcon?: never;
};

type ButtonAvailability =
  | { disabled?: boolean; loading?: never }
  | { disabled?: never; loading?: boolean };

export type ButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "disabled"
> &
  ButtonAvailability & {
    /** Expands the native pointer target; the caller reserves unclipped, nonoverlapping layout space. */
    hitArea?: "minimum";
    /** Ghost/neutral only: native contrast and inset focus on a caller-owned semantic scrim. */
    context?: "default" | "on-scrim";
    intent: ButtonIntent;
    /** Explicit companion palette; effective only for accent intent. Off uses neutral treatment. */
    accentPalette?: "primary" | "secondary";
    size?: ButtonSize;
    variant: ButtonVariant;
    width?: ButtonWidth;
  } & (ButtonTextContent | ButtonIconContent);

const closerPaint = "data-hito-closer-paint";
const closerProperties = ["default", "hover", "pressed", "foreground"].map(state => "--hito-closer-button-" + state);

function blocksStatusCue(style: CSSStyleDeclaration) {
  return style.filter !== "none" || style.backdropFilter !== "none" || style.mixBlendMode !== "normal" ||
    style.contentVisibility === "hidden" || (style.clip !== "auto" && style.clip !== "");
}

function readPrimaryCue(button: HTMLButtonElement, label: HTMLSpanElement, status = false) {
  const doc = button.ownerDocument;
  const root = doc.documentElement;
  const view = doc.defaultView;
  if (!view || root.dataset.hitoTheme !== "neutral" || !button.closest("main") ||
    view.matchMedia("(forced-colors: active)").matches || button.getRootNode() !== doc) return undefined;
  const rootStyle = view.getComputedStyle(root);
  const style = view.getComputedStyle(button);
  if (style.colorScheme !== rootStyle.colorScheme ||
    style.getPropertyValue("--focus-indicator-color") !== rootStyle.getPropertyValue("--focus-indicator-color")) return undefined;
  if (status && (blocksStatusCue(rootStyle) || rootStyle.opacity !== "1" ||
    rootStyle.clipPath !== "none" || rootStyle.maskImage !== "none")) return undefined;
  if ([...button.style].some(name => name.startsWith("--button-") || ["color", "background", "background-color", "outline", "outline-offset"].includes(name))) return undefined;
  const labelStyle = view.getComputedStyle(label);
  const text = doc.createRange();
  text.selectNodeContents(label);
  const bounds = text.getBoundingClientRect();
  if (!label.textContent?.trim() || labelStyle.visibility !== "visible" || Number(labelStyle.opacity) !== 1 ||
    labelStyle.clipPath !== "none" || labelStyle.color !== style.color || bounds.width <= 0 || bounds.height <= 0) return undefined;
  if (status && (blocksStatusCue(labelStyle) || labelStyle.maskImage !== "none")) return undefined;
  const box = button.getBoundingClientRect();
  const width = style.getPropertyValue("--focus-indicator-width").trim();
  const offset = style.getPropertyValue("--focus-indicator-offset").trim();
  if (width !== "2px" || offset !== "2px" ||
    ((button.ownerDocument.documentElement.hasAttribute("data-hito-keyboard-navigation") && button.matches(":focus")) && (style.outlineWidth !== width || style.outlineOffset !== offset)) ||
    box.width <= 0 || box.height <= 0 ||
    bounds.left < box.left || bounds.right > box.right || bounds.top < box.top || bounds.bottom > box.bottom) return undefined;
  let parentPaint: string | undefined;
  let parentNode: HTMLElement | undefined;
  for (let node: HTMLElement | null = button; node && node !== root; node = node.parentElement) {
    const paint = view.getComputedStyle(node);
    if (node.hasAttribute("data-hito-theme") || node.hasAttribute("data-hito-color-scheme") ||
      paint.visibility !== "visible" || Number(paint.opacity) !== 1 || paint.clipPath !== "none" ||
      paint.maskImage !== "none" || paint.backgroundImage !== "none") return undefined;
    if (status && blocksStatusCue(paint)) return undefined;
    if (node !== button && (paint.overflowX !== "visible" || paint.overflowY !== "visible")) return undefined;
    if (node !== button && parentPaint === undefined && paint.backgroundColor !== "rgba(0, 0, 0, 0)") {
      parentPaint = paint.backgroundColor;
      parentNode = node;
    }
  }
  if (!parentPaint || !/^rgb\(/.test(parentPaint)) return undefined;
  return { parentPaint, parentNode, rootStyle, style };
}

function verifyCloserPaint(button: HTMLButtonElement, label: HTMLSpanElement) {
  const cue = readPrimaryCue(button, label);
  if (!cue) return false;
  const { rootStyle, style, parentPaint } = cue;
  if (closerProperties.some(name => !rootStyle.getPropertyValue(name).trim() ||
    rootStyle.getPropertyValue(name) !== style.getPropertyValue(name))) return false;
  const doc = button.ownerDocument;
  const view = doc.defaultView!;
  const probe = doc.createElement("span");
  probe.hidden = true;
  button.append(probe);
  try {
    const color = (name: string) => {
      probe.style.color = `var(${name})`;
      return view.getComputedStyle(probe).color === parentPaint;
    };
    if (!["canvas", "base", "raised", "overlay"].some(layer => color("--color-surface-" + layer))) return false;
    const rgb = (value: string) => {
      const channels = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(value);
      return channels?.slice(1).map(Number);
    };
    const sample = (name: string) => {
      probe.style.color = `var(${name})`;
      return rgb(view.getComputedStyle(probe).color);
    };
    const parent = rgb(parentPaint);
    const ink = sample(closerProperties[3]);
    const focus = sample("--focus-indicator-color");
    return !!parent && !!ink && !!focus && contrastRatio(focus,parent) >= 3 &&
      closerProperties.slice(0,3).every(name => {
        const fill = sample(name);
        return !!fill && contrastRatio(ink,fill) >= 4.5;
      });
  } finally {
    probe.remove();
  }
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    "aria-disabled": ariaDisabled,
    accentPalette = "primary",
    "aria-label": ariaLabel,
    children,
    className,
    context = "default",
    disabled = false,
    hitArea,
    icon,
    intent,
    leadingIcon,
    loading = false,
    onClick,
    size = "md",
    trailingIcon,
    type = "button",
    variant,
    width = "content",
    ...props
  },
  ref,
) {
  const { [tintSlotProp]: tintSlot, ...hostProps } = props as typeof props & { [tintSlotProp]?: TintSlot };
  const isLoading = loading && !disabled;
  const onScrim = context === "on-scrim" && variant === "ghost" && intent === "neutral";
  const isAriaDisabled = ariaDisabled === true || ariaDisabled === "true";
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusRef = useFieldFocusRef(buttonRef);
  const labelRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (buttonRef.current) return attachTintHost(tintSlot, buttonRef.current, labelRef.current ?? undefined);
  }, [tintSlot]);
  useImperativeHandle(ref, () => buttonRef.current!, []);
  useLayoutEffect(() => {
    const button = buttonRef.current, label = labelRef.current;
    if (!button || !label || variant !== "primary" || intent !== "accent" || accentPalette !== "primary" ||
      context !== "default" || icon || leadingIcon || trailingIcon || disabled || isLoading || isAriaDisabled ||
      typeof children !== "string" || !children.trim()) return;
    const view = button.ownerDocument.defaultView;
    if (!view?.MutationObserver || !view.ResizeObserver) return;
    const update = () => button.toggleAttribute(closerPaint, verifyCloserPaint(button, label));
    const mutations = new view.MutationObserver(update);
    const sizes = new view.ResizeObserver(update);
    for (let node: HTMLElement | null = button; node; node = node.parentElement) {
      mutations.observe(node, {attributes:true,attributeFilter:["style","class","hidden","data-hito-theme","data-hito-color-scheme","data-hito-keyboard-navigation"]});
    }
    mutations.observe(label, {attributes:true,characterData:true,childList:true,subtree:true});
    sizes.observe(button);
    sizes.observe(label);
    const forced = view.matchMedia("(forced-colors: active)");
    forced.addEventListener("change", update);
    button.addEventListener("focus", update);
    button.addEventListener("blur", update);
    update();
    return () => {
      mutations.disconnect();
      sizes.disconnect();
      forced.removeEventListener("change", update);
      button.removeEventListener("focus", update);
      button.removeEventListener("blur", update);
      button.removeAttribute(closerPaint);
    };
  });
  useLayoutEffect(() => {
    const button = buttonRef.current, label = labelRef.current;
    if (!button || !label || variant !== "primary" || (intent !== "success" && intent !== "destructive") ||
      context !== "default" || icon || disabled || isLoading || isAriaDisabled ||
      typeof children !== "string" || !children.trim()) return;
    const view = button.ownerDocument.defaultView;
    if (!view?.MutationObserver || !view.ResizeObserver) return;
    const registration = registerStatusButton({
      node: button, family: intent,
      cue: () => {
        if (button.closest('dialog,[role="dialog"],[role="menu"],[popover]')) return;
        const cue = readPrimaryCue(button, label, true);
        if (!cue?.parentNode) return;
        const parent = cue.parentNode.getBoundingClientRect();
        const box = button.getBoundingClientRect();
        const reach = 4; // The existing 2px outline sits beyond a 2px gap.
        if (box.left - reach < parent.left || box.right + reach > parent.right ||
          box.top - reach < parent.top || box.bottom + reach > parent.bottom) return;
        if ((button.ownerDocument.documentElement.hasAttribute("data-hito-keyboard-navigation") && button.matches(":focus"))) {
          return { parentPaint: cue.parentPaint, focusPaint: cue.style.outlineColor };
        }
        const probe = button.ownerDocument.createElement("span");
        probe.hidden = true;
        probe.style.color = "var(--focus-indicator-color)";
        button.append(probe);
        const focusPaint = view.getComputedStyle(probe).color;
        probe.remove();
        return { parentPaint: cue.parentPaint, focusPaint };
      },
    });
    const update = registration.refresh;
    const mutations = new view.MutationObserver(records => {
      if (records.some(record => record.target !== button || record.attributeName !== "style" ||
        !registration.ownsStyleMutation())) update();
    });
    const sizes = new view.ResizeObserver(update);
    for (let node: HTMLElement | null = button; node; node = node.parentElement) {
      mutations.observe(node, { attributes: true, attributeFilter: [
        "style", "class", "hidden", "disabled", "aria-disabled", "data-hito-theme", "data-hito-color-scheme", "data-hito-keyboard-navigation",
      ] });
    }
    mutations.observe(label, { attributes: true, characterData: true, childList: true, subtree: true });
    sizes.observe(button);
    sizes.observe(label);
    const forced = view.matchMedia("(forced-colors: active)");
    forced.addEventListener("change", update);
    button.addEventListener("focus", update);
    button.addEventListener("blur", update);
    return () => {
      mutations.disconnect();
      sizes.disconnect();
      forced.removeEventListener("change", update);
      button.removeEventListener("focus", update);
      button.removeEventListener("blur", update);
      registration.cleanup();
    };
  }, [variant, intent, context, icon, disabled, isLoading, isAriaDisabled, children]);
  const iconPosition = icon
    ? "only"
    : leadingIcon && trailingIcon
      ? "both"
      : leadingIcon
        ? "leading"
        : trailingIcon
          ? "trailing"
          : undefined;

  function handleClick(event: ReactMouseEvent<HTMLButtonElement>) {
    if (isLoading || isAriaDisabled) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    onClick?.(event);
  }

  return (
    <button
      {...hostProps}
      aria-label={ariaLabel}
      aria-busy={isLoading || undefined}
      aria-disabled={isLoading || isAriaDisabled || undefined}
      className={classNames(styles.root, className)}
      data-hit-area={hitArea}
      data-context={onScrim ? "on-scrim" : undefined}
      data-hito-closer-paint={undefined}
      data-hito-tint-primary-perimeter={undefined}
      {...{ [statusPaintMarker]: undefined }}
      {...(onScrim ? { "data-hito-color-scheme": "dark" } : {})}
      data-icon-position={iconPosition}
      data-intent={intent}
      data-accent-palette={intent === "accent" && accentPalette === "secondary" ? "secondary" : undefined}
      data-loading={isLoading || undefined}
      data-size={size}
      data-variant={variant}
      data-width={width}
      disabled={disabled}
      onClick={handleClick}
      ref={focusRef}
      type={type}
    >
      {icon ? (
        isLoading ? null : <Icon name={icon} size={size} />
      ) : (
        <>
          {leadingIcon ? <Icon name={leadingIcon} size={size} /> : null}
          <span ref={labelRef}>{children}</span>
          {trailingIcon ? <Icon name={trailingIcon} size={size} /> : null}
        </>
      )}
      {isLoading ? (
        <span aria-hidden className={styles.loadingIndicator}>
          <Spinner size={size} />
        </span>
      ) : null}
    </button>
  );
});
