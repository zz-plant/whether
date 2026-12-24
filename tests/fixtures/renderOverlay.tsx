import { mock } from "bun:test";
import type { ComponentProps, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as baseDialog from "@base-ui/react/dialog";
import * as briefArtifactHook from "../../app/components/useBriefArtifact";
import type { BriefArtifact } from "../../lib/report/briefArtifact";
import { mountRouter } from "./renderPage";

const mockAny: any = mock;
const realDialog = { ...baseDialog };
const realArtifactHook = { ...briefArtifactHook };

type PartProps = Pick<ComponentProps<"div">, "children" | "className" | "aria-label">;

const box = ({ children, className, "aria-label": label }: PartProps) => <div className={className} aria-label={label}>{children}</div>;

/**
 * An overlay (the share rail, the command palette, a slide panel) as it reads once open.
 *
 * Its dialog is portalled into `document.body`, so a server render draws nothing and the suite
 * has no DOM. For the length of one render the dialog's parts are plain boxes, and the brief the
 * overlay would read out of the page is handed to it; every other part is the overlay's own.
 * Both modules go back afterwards, because `mock.module` is process-wide.
 */
export const renderOverlay = (overlay: ReactNode, { artifact = null }: { artifact?: BriefArtifact | null } = {}): string => {
  mountRouter();
  mockAny.module("@base-ui/react/dialog", () => ({
    ...realDialog,
    Dialog: {
      ...realDialog.Dialog,
      Root: ({ children }: PartProps) => <>{children}</>,
      Portal: ({ children }: PartProps) => <>{children}</>,
      Backdrop: () => null,
      Popup: ({ children, className, "aria-label": label }: PartProps) => <dialog open className={className} aria-label={label}>{children}</dialog>,
      Title: box,
      Description: box,
      Close: ({ children, className, "aria-label": label }: PartProps) => <button type="button" className={className} aria-label={label}>{children}</button>,
    },
  }));
  mockAny.module("../../app/components/useBriefArtifact", () => ({ ...realArtifactHook, useBriefArtifact: () => artifact }));
  const hadDocument = Reflect.has(globalThis, "document");
  /* The palette asks the page which of the brief's own controls it has. */
  if (!hadDocument) Reflect.set(globalThis, "document", { querySelector: () => null });
  try {
    return renderToStaticMarkup(overlay);
  } finally {
    if (!hadDocument) Reflect.deleteProperty(globalThis, "document");
    mockAny.module("@base-ui/react/dialog", () => realDialog);
    mockAny.module("../../app/components/useBriefArtifact", () => realArtifactHook);
  }
};
