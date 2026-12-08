"use client";

import "../../focus-navigation";

import { useCallback, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from "react";
import { commitTintComposition, makeTintComposition, tintHostRef } from "../../theme-tint-membership";
import { Card } from "../Card/Card";
import { Dialog } from "../Dialog/Dialog";
import { Surface } from "../Surface/Surface";
import { Button } from "../Button/Button";
import type { IconName } from "../Icon/icon-catalog";
import { Link } from "../Link/Link";
import { Menu } from "../Menu/Menu";
import { Text } from "../Text/Text";
import { Tooltip } from "../Tooltip/Tooltip";
import { classNames } from "../class-names";
import styles from "./AppShell.module.css";

export type AppShellPresentation = { compact: boolean; mobile: boolean };
export type AppShellNavItem = {
  id: string;
  label: string;
  icon: IconName;
  current?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  accessibleLabel?: string;
};
export type AppShellProps = {
  lang?: string;
  colorScheme?: "light" | "dark";
  className?: string;
  mainId: string;
  skipLabel: string;
  collapseLabel: string;
  expandLabel: string;
  service: (presentation: AppShellPresentation) => ReactNode;
  navigation?: {
    label: string;
    triggerLabel: string;
    items: readonly AppShellNavItem[];
    /** The application keeps its route, permission and leave/save guards. */
    onAction: (id: string) => void;
  };
  user?: (presentation: AppShellPresentation) => ReactNode;
  utility?: (presentation: AppShellPresentation) => ReactNode;
  /** Pending domain actions can suspend navigation without suspending layout controls. */
  navigationDisabled?: boolean;
  /** Logical successor for an application-owned setup reminder that can disappear. */
  currentItemRef?: Ref<HTMLButtonElement>;
  children: ReactNode;
};

const mobileQuery = "(max-width: 63.999rem)";
const mobileSnapshot = () => window.matchMedia(mobileQuery).matches;
const serverSnapshot = () => false;

const tintTypes = new Map<unknown, "surface" | "card" | "dialog" | "header" | "body" | "footer" | "text" | "button">([
  [Surface, "surface"], [Card, "card"], [Dialog, "dialog"], [Dialog.Header, "header"], [Dialog.Body, "body"],
  [Dialog.Footer, "footer"], [Text, "text"], [Button, "button"],
]);

// Decorative backdrops follow the same token-sized rows as the real native controls.
function backdropPosition(index: number) {
  return { transform: `translateY(calc(${index} * (100% + var(--app-shell-row-gap))))` };
}

function DesktopNavigation({ id, navigation, suspended, children }: {
  id: string; navigation: NonNullable<AppShellProps["navigation"]>; suspended: boolean; children: ReactNode;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const current = navigation.items.findIndex(item => item.current);
  const hovered = suspended ? -1 : navigation.items.findIndex(item => item.id === hoveredId && !item.disabled);
  return <nav id={id} aria-label={navigation.label} className={styles.navigation}
    onPointerOver={event => {
      if (event.pointerType === "touch" || !matchMedia("(hover: hover) and (pointer: fine)").matches) { setHoveredId(null); return; }
      const slot = event.target instanceof Element && event.target.closest<HTMLElement>("[data-shell-item]");
      if (slot) setHoveredId(slot.dataset.shellItem ?? null);
    }} onPointerLeave={() => setHoveredId(null)} onPointerCancel={() => setHoveredId(null)}>
    {current >= 0 && <span aria-hidden="true" data-selection-indicator className={styles.selectionIndicator}
      data-disabled={suspended || navigation.items[current].disabled || undefined} style={backdropPosition(current)} />}
    {hovered >= 0 && <span aria-hidden="true" data-hover-indicator className={styles.hoverIndicator} style={backdropPosition(hovered)} />}
    {children}
  </nav>;
}

/** Structural workspace presentation only; no routes, identity, data or persisted preferences. */
export function AppShell({ lang, colorScheme, className, mainId, skipLabel, collapseLabel, expandLabel,
  service, navigation, user, utility, navigationDisabled = false, currentItemRef, children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [preview, setPreview] = useState(false);
  const [motion, setMotion] = useState<"pointer" | "instant">("instant");
  const pointerFocus = useRef(false), pointerDown = useRef(false);
  const sidebar = useRef<HTMLElement>(null), pointerInside = useRef(false), dismissed = useRef(false), touch = useRef(false);
  const focusReturn = useRef<{ element: HTMLElement; slot: HTMLElement } | null>(null);
  const returnToNavigation = useRef(false);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const subscribe = useCallback((change: () => void) => {
    const query = window.matchMedia(mobileQuery);
    const update = () => { setNavigationOpen(false); setPreview(false); dismissed.current = false; pointerInside.current = false; pointerFocus.current = false; pointerDown.current = false; setMotion("instant"); change(); };
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const mobile = useSyncExternalStore(subscribe, mobileSnapshot, serverSnapshot);
  const temporary = collapsed && preview && !mobile;
  const presentation = { compact: collapsed && !temporary && !mobile, mobile };
  const rememberFocus = useCallback(() => {
    const element = sidebar.current?.ownerDocument.activeElement;
    const slot = element instanceof HTMLElement ? element.closest<HTMLElement>("[data-shell-focus]") : null;
    focusReturn.current = element instanceof HTMLElement && slot ? { element, slot } : null;
  }, []);
  useLayoutEffect(() => {
    const previous = focusReturn.current;
    focusReturn.current = null;
    if (returnToNavigation.current) {
      returnToNavigation.current = false;
      sidebar.current?.querySelector<HTMLElement>("[aria-current='page'], ." + styles.service + " button")?.focus({ preventScroll: true });
    }
    if (previous && !previous.element.isConnected && sidebar.current?.ownerDocument.activeElement === document.body)
      previous.slot.querySelector<HTMLElement>("button:not(:disabled), a[href], [tabindex='0']")?.focus({ preventScroll: true });
  }, [temporary, collapsed, mobile]);
  useLayoutEffect(() => {
    const element = sidebar.current;
    if (!temporary || !element) return;
    const dismiss = () => {
      if (pointerInside.current || (!pointerFocus.current && element.contains(element.ownerDocument.activeElement)) || element.querySelector(":popover-open, dialog[open]")) return;
      rememberFocus(); setPreview(false);
    };
    const observer = new MutationObserver(dismiss);
    observer.observe(element, { subtree: true, attributes: true, attributeFilter: ["aria-expanded", "open"] });
    element.addEventListener("toggle", dismiss, true);
    return () => { observer.disconnect(); element.removeEventListener("toggle", dismiss, true); };
  }, [temporary, rememberFocus]);
  const navigationId = useId();
  const activate = (id: string) => {
    const item = navigation?.items.find(item => item.id === id);
    if (item && !item.disabled && !navigationDisabled) navigation?.onAction(id);
  };
  const tint = makeTintComposition({
    main: children,
    service: service(presentation),
    utility: utility?.(presentation),
    user: user?.(presentation),
  }, tintTypes);
  const registerSidebar = tintHostRef(tint.sidebar);
  useLayoutEffect(() => commitTintComposition(tint.generation), [tint.generation]);
  return <div ref={tintHostRef(tint.shell)} className={classNames(styles.shell, className)} lang={lang} data-app-shell
    data-compact={collapsed && !mobile || undefined} data-preview={temporary || undefined} data-motion={motion} data-hito-color-scheme={colorScheme}
    onPointerDownCapture={event => {
      if (sidebar.current?.contains(event.target as Node)) return;
      pointerFocus.current = true; pointerDown.current = false;
      setMotion(event.pointerType === "mouse" ? "pointer" : "instant");
      if (temporary && !sidebar.current?.querySelector(":popover-open, dialog[open]")) { rememberFocus(); setPreview(false); }
    }}
    onPointerOverCapture={event => { if (event.pointerType === "mouse" && motion !== "pointer") setMotion("pointer"); }}
    onPointerMoveCapture={event => { if (event.pointerType === "mouse" && motion !== "pointer") setMotion("pointer"); }}
    onKeyDownCapture={event => { touch.current = false; pointerFocus.current = false; pointerDown.current = false; setMotion("instant"); if (event.key === "Tab") dismissed.current = false; }}>
    <Link href={`#${mainId}`} className={styles.skip}>{skipLabel}</Link>
    <aside ref={node => {
      sidebar.current = node;
      const cleanup = registerSidebar?.(node);
      return () => { cleanup?.(); sidebar.current = null; };
    }} className={styles.sidebar}
      onPointerDownCapture={event => { touch.current = event.pointerType === "touch"; pointerFocus.current = true; pointerDown.current = true; setMotion(event.pointerType === "mouse" ? "pointer" : "instant"); }}
      onPointerUpCapture={() => { pointerDown.current = false; }}
      onPointerCancelCapture={() => { pointerDown.current = false; }}
      onPointerEnter={event => {
        pointerInside.current = true;
        if (collapsed && !mobile && !dismissed.current && event.pointerType === "mouse" && matchMedia("(hover: hover) and (pointer: fine)").matches) {
          setMotion("pointer"); rememberFocus(); setPreview(true);
        }
      }}
      onPointerLeave={() => {
        pointerInside.current = false; pointerDown.current = false; dismissed.current = false;
        if ((pointerFocus.current || !sidebar.current?.contains(document.activeElement)) && !sidebar.current?.querySelector(":popover-open, dialog[open]")) { rememberFocus(); setPreview(false); }
      }}
      onFocusCapture={event => {
        if (!pointerDown.current && event.target instanceof HTMLElement && event.target.ownerDocument.documentElement.hasAttribute("data-hito-keyboard-navigation")) pointerFocus.current = false;
        if (collapsed && !mobile && !dismissed.current && !touch.current && !pointerFocus.current) { setMotion("instant"); rememberFocus(); setPreview(true); }
      }}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          if (event.relatedTarget instanceof HTMLElement) pointerFocus.current = false;
          dismissed.current = false; if (!pointerInside.current) setPreview(false);
        }
      }}
      onKeyDown={event => {
        touch.current = false;
        if (event.key === "Escape" && temporary && !event.defaultPrevented && !sidebar.current?.querySelector(":popover-open, dialog[open]")) {
          if (event.target instanceof HTMLElement && event.target.closest(`.${styles.collapseSlot}`))
            returnToNavigation.current = true;
          event.preventDefault(); dismissed.current = true; rememberFocus(); setPreview(false);
        }
      }}>
      <div className={styles.sidebarContent}>
      <div ref={tintHostRef(tint.service)} className={styles.service} data-shell-service data-shell-focus inert={navigationDisabled}>{tint.serviceContent}</div>
      {navigation?.items.length ? <>
        <div className={styles.mobileNavigation}>
          <Menu label={navigation.label} size="md" align="end" open={mobile && navigationOpen && !navigationDisabled} onOpenChange={setNavigationOpen}
            trigger={<Button size="md" variant="ghost" intent="neutral" icon="controls/hamburger" hitArea="minimum"
              disabled={navigationDisabled} aria-label={navigation.triggerLabel} />}
            items={navigation.items.map(item => ({ id: item.id, label: item.disabled && item.disabledReason ? `${item.label} · ${item.disabledReason}` : item.accessibleLabel ?? item.label,
              icon: item.icon, checked: Boolean(item.current), disabled: item.disabled || navigationDisabled }))} onAction={activate} />
        </div>
        <DesktopNavigation id={navigationId} navigation={navigation} suspended={navigationDisabled}>
          {navigation.items.map(item => {
            const disabled = item.disabled || navigationDisabled;
            const props = { ref: item.current ? currentItemRef : undefined, size: "md" as const, variant: item.current ? "soft" as const : "ghost" as const, intent: "neutral" as const,
              disabled, "aria-current": item.current ? "page" as const : undefined,
              title: item.disabled ? item.disabledReason : undefined, onClick: () => activate(item.id), className: styles.navButton };
            const button = <Button {...props} icon={item.icon} hitArea={presentation.compact ? "minimum" : undefined}
              width={presentation.compact ? undefined : "full"} aria-label={item.accessibleLabel ?? item.label} />;
            return <div key={item.id} className={styles.navSlot} data-shell-item={item.id} data-shell-focus>
              {presentation.compact && !disabled ? <Tooltip trigger={button} content={item.accessibleLabel ?? item.label} /> : button}
              <Text as="span" variant="ui-md" className={styles.navLabel} data-shell-label="" aria-hidden="true" aria-disabled={disabled || undefined}>{item.label}</Text>
            </div>;
          })}
        </DesktopNavigation>
      </> : null}
      {utility ? <div ref={tintHostRef(tint.utility)} className={styles.utility} data-shell-focus>{tint.utilityContent}</div> : null}
      {user ? <div ref={tintHostRef(tint.user)} className={styles.user} data-shell-focus inert={navigationDisabled}>{tint.userContent}</div> : null}
      <div className={styles.collapseSlot}>
        <Button variant="soft" intent="neutral" size="sm" hitArea="minimum" icon={collapsed ? "controls/pin" : "arrows/basic/left"}
          aria-label={collapsed ? expandLabel : collapseLabel} aria-expanded={!collapsed} aria-controls={navigation?.items.length ? navigationId : undefined}
          onClick={() => { dismissed.current = true; returnToNavigation.current = !collapsed; rememberFocus(); setPreview(false); setCollapsed(value => !value); }} className={styles.collapse} />
      </div>
      </div>
    </aside>
    <main ref={tintHostRef(tint.main)} id={mainId} tabIndex={-1} className={styles.main}>{tint.mainContent}</main>
  </div>;
}
