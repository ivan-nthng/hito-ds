import { Children, Fragment, cloneElement, isValidElement, type ReactNode } from "react";

export const tintSlotProp = "__hitoTintSlot";
export const tintPaintMarker = "data-hito-owned-tint-paint";
export type TintHostKind = "shell" | "sidebar" | "main" | "service" | "utility" | "user" |
  "surface" | "card" | "boundary" | "dialog" | "header" | "body" | "footer" | "text" | "button";
type SlotKind = Exclude<TintHostKind, "shell" | "sidebar" | "main" | "service" | "utility" | "user" | "boundary">;
type SlotProps = { children?: ReactNode; titleAdornment?: ReactNode; actions?: ReactNode; tintBoundary?: string;
  elevation?: string; intent?: string; variant?: string; icon?: unknown };
export type TintSlot = {
  kind: TintHostKind;
  parent?: TintSlot;
  host?: HTMLElement;
  label?: HTMLSpanElement;
  raised?: boolean;
  requiredPerimeter?: "warning" | "success" | "destructive";
  generation: TintGeneration;
};
export type TintGeneration = {
  slots: TintSlot[];
  shell: TintSlot;
  reason?: string;
  changed?: () => void;
};
const authentic = new WeakSet<TintSlot>();
const live = new WeakMap<Document, Set<TintGeneration>>();
const listeners = new WeakMap<Document, () => void>();
const hostRefs = new WeakMap<TintSlot, (node: HTMLElement | null) => (() => void) | undefined>();

export function makeTintComposition(
  slots: Record<"main" | "service" | "utility" | "user", ReactNode>,
  types: ReadonlyMap<unknown, SlotKind>,
) {
  const generation: TintGeneration = { slots: [], shell: undefined! };
  function slot(kind: TintHostKind, parent?: TintSlot) {
    const entry: TintSlot = { kind, parent, generation };
    authentic.add(entry);
    generation.slots.push(entry);
    return entry;
  }
  const shell = generation.shell = slot("shell");
  const sidebar = slot("sidebar", shell);
  const main = slot("main", shell);
  const service = slot("service", sidebar);
  const utility = slots.utility == null ? undefined : slot("utility", sidebar);
  const user = slots.user == null ? undefined : slot("user", sidebar);
  function wrap(content: ReactNode, parent: TintSlot): ReactNode {
    try {
      return Children.map(content, child => {
        if (child == null) return child;
        if (!isValidElement<SlotProps>(child)) {
          generation.reason = "A tinted slot contains an unowned node or portal.";
          return child;
        }
        if (child.type === Fragment) return cloneElement(child, undefined, wrap(child.props.children, parent));
        const kind = types.get(child.type);
        if (!kind || (kind === "card" && child.props.tintBoundary) ||
          (["header", "body", "footer"].includes(kind) && parent.kind !== "dialog") ||
          (parent.kind === "dialog" && !["header", "body", "footer"].includes(kind))) {
          generation.reason = "A tinted slot contains an unadmitted component.";
          return child;
        }
        const actualKind = kind === "surface" && child.props.tintBoundary === "standard" ? "boundary" : kind;
        const entry = slot(actualKind, parent);
        entry.raised = kind === "card" && child.props.elevation === "raised";
        const props: SlotProps & { [tintSlotProp]: TintSlot } = { [tintSlotProp]: entry };
        if (kind === "button" || kind === "text") {
          const content = child.props.children;
          if (kind === "button" && child.props.variant === "primary" &&
              (child.props.intent === "warning" || child.props.intent === "success" || child.props.intent === "destructive")) {
            entry.requiredPerimeter = child.props.intent;
          }
          if (content != null && (typeof content !== "string" || !content.trim())) {
            generation.reason = "A tinted Text or Button needs its source-owned plain text cue.";
          }
        } else if (actualKind !== "boundary") {
          props.children = wrap(child.props.children, entry);
          if (kind === "header") {
            props.actions = wrap(child.props.actions, entry);
            props.titleAdornment = wrap(child.props.titleAdornment, entry);
          }
        }
        return cloneElement(child, props);
      });
    } catch {
      generation.reason = "A tinted slot could not enumerate its children.";
      return content;
    }
  }
  return { generation, shell, sidebar, main, service, utility, user,
    mainContent: wrap(slots.main, main),
    serviceContent: wrap(slots.service, service),
    utilityContent: utility && wrap(slots.utility, utility),
    userContent: user && wrap(slots.user, user),
  };
}

export function attachTintHost(slot: TintSlot | undefined, host: HTMLElement, label?: HTMLSpanElement) {
  if (!slot || !authentic.has(slot)) return;
  slot.host = host;
  slot.label = label;
  slot.generation.changed?.();
  return () => {
    if (slot.host !== host) return;
    slot.host = undefined;
    slot.label = undefined;
    slot.generation.changed?.();
  };
}

export function tintHostRef(slot: TintSlot | undefined) {
  if (!slot) return;
  let ref = hostRefs.get(slot);
  if (!ref) {
    ref = node => node ? attachTintHost(slot, node) : undefined;
    hostRefs.set(slot, ref);
  }
  return ref;
}

export function commitTintComposition(generation: TintGeneration) {
  const document = generation.shell.host?.ownerDocument;
  if (!document) return;
  let set = live.get(document);
  if (!set) live.set(document, set = new Set());
  set.add(generation);
  const changed = () => listeners.get(document)?.();
  generation.changed = changed;
  changed();
  return () => {
    generation.changed = undefined;
    set.delete(generation);
    changed();
  };
}

export function tintComposition(document: Document) {
  const set = live.get(document);
  if (set?.size !== 1) throw new Error("Surface tint requires exactly one connected AppShell.");
  const generation = [...set][0];
  if (generation.reason) throw new Error(generation.reason);
  const seen = new Set<HTMLElement>();
  for (const { host, parent } of generation.slots) {
    if (!host || !host.isConnected || host.ownerDocument !== document || seen.has(host) ||
        (parent && (parent.host === host || !parent.host?.contains(host)))) {
      throw new Error("A required AppShell slot has no matching committed host.");
    }
    seen.add(host);
  }
  return generation;
}

export function observeTintCompositions(document: Document, listener: () => void) {
  listeners.set(document, listener);
  return () => listeners.delete(document);
}
