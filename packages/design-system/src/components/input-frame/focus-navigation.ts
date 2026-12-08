import { useCallback, type Ref } from "react";

const pointerAttribute = "data-hito-field-pointer-focus";
const documents = new WeakMap<Document, { users: number; detach: () => void }>();

export function observeFocusNavigation(document: Document) {
  let entry = documents.get(document);
  if (!entry) {
    const root = document.documentElement;
    const pointer = () => {
      root.setAttribute(pointerAttribute, "");
      root.removeAttribute("data-hito-keyboard-navigation");
    };
    pointer();
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      root.removeAttribute(pointerAttribute);
      root.setAttribute("data-hito-keyboard-navigation", "");
    };
    document.addEventListener("pointerdown", pointer, true);
    document.addEventListener("touchstart", pointer, { capture: true, passive: true });
    document.addEventListener("keydown", key, true);
    entry = { users: 0, detach: () => {
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("touchstart", pointer, true);
      document.removeEventListener("keydown", key, true);
      root.removeAttribute(pointerAttribute);
      root.removeAttribute("data-hito-keyboard-navigation");
      documents.delete(document);
    } };
    documents.set(document, entry);
  }
  const subscription = entry;
  subscription.users++;
  return () => {
    if (--subscription.users === 0) subscription.detach();
  };
}

export function useFieldFocusRef<T extends HTMLElement>(ref?: Ref<T>) {
  return useCallback((node: T | null) => {
    if (!node) return;
    const detach = observeFocusNavigation(node.ownerDocument);
    const cleanup = typeof ref === "function" ? ref(node) : undefined;
    if (ref && typeof ref !== "function") ref.current = node;
    return () => {
      detach();
      if (typeof cleanup === "function") cleanup();
      else if (typeof ref === "function") ref(null);
      else if (ref) ref.current = null;
    };
  }, [ref]);
}
