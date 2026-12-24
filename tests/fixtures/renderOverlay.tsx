import { mock } from "bun:test";
import type { ComponentProps, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as baseDialog from "@base-ui/react/dialog";
import * as basePopover from "@base-ui/react/popover";
import * as briefArtifactHook from "../../app/components/useBriefArtifact";
import type { BriefArtifact } from "../../lib/report/brief/briefArtifact";
import { mountRouter } from "./renderPage";

const mockAny: any = mock;
const realDialog = { ...baseDialog };
const realPopover = { ...basePopover };
const realArtifactHook = { ...briefArtifactHook };

type PartProps = Pick<ComponentProps<"div">, "children" | "className" | "aria-label">;

const through = ({ children }: PartProps) => <>{children}</>;
const box = ({ children, className, "aria-label": label }: PartProps) => <div className={className} aria-label={label}>{children}</div>;
const button = ({ children, className, "aria-label": label }: PartProps) => <button type="button" className={className} aria-label={label}>{children}</button>;
const popup = ({ children, className, "aria-label": label }: PartProps) => <dialog open className={className} aria-label={label}>{children}</dialog>;
const nothing = () => null;

const OPEN_PARTS = { Root: through, Portal: through, Positioner: through, Backdrop: nothing, Arrow: nothing, Popup: popup, Title: box, Description: box, Close: button, Trigger: button };

/**
 * An overlay (the share rail, the command palette, a slide panel, a picker's calendar) as it
 * reads once open.
 *
 * It is portalled into `document.body`, so a server render draws nothing and the suite has no
 * DOM. For the length of one render the dialog's and the popover's parts are plain elements, and
 * the brief the overlay would read out of the page is handed to it; everything else is the
 * overlay's own. The modules go back afterwards, because `mock.module` is process-wide.
 */
export const renderOverlay = (overlay: ReactNode, { artifact = null, search = "" }: { artifact?: BriefArtifact | null; search?: string } = {}): string => {
  mountRouter("/", search);
  mockAny.module("@base-ui/react/dialog", () => ({ ...realDialog, Dialog: { ...realDialog.Dialog, ...OPEN_PARTS } }));
  mockAny.module("@base-ui/react/popover", () => ({ ...realPopover, Popover: { ...realPopover.Popover, ...OPEN_PARTS } }));
  mockAny.module("../../app/components/useBriefArtifact", () => ({ ...realArtifactHook, useBriefArtifact: () => artifact }));
  const hadDocument = Reflect.has(globalThis, "document");
  /* The palette asks the page which of the brief's own controls it has. */
  if (!hadDocument) Reflect.set(globalThis, "document", { querySelector: () => null });
  try {
    return renderToStaticMarkup(overlay);
  } finally {
    if (!hadDocument) Reflect.deleteProperty(globalThis, "document");
    mockAny.module("@base-ui/react/dialog", () => realDialog);
    mockAny.module("@base-ui/react/popover", () => realPopover);
    mockAny.module("../../app/components/useBriefArtifact", () => realArtifactHook);
    mountRouter();
  }
};
