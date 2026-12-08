import { observeFocusNavigation } from "./components/input-frame/focus-navigation";

// One document-lifetime subscription also covers dialogs and controls without fields.
// Component refs register additional owner documents (for example, iframe portals).
if (typeof document !== "undefined") observeFocusNavigation(document);
