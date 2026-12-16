import { X, type LucideProps } from "lucide-react";

type IconProps = LucideProps & { title?: string };

/** The one stroke weight for icons drawn by the shared pieces and by the host's own icons. */
export const ICON_STROKE_WIDTH = 1.8;

/** The × inside the shared close key (`CLOSE_CONTROL_CLASS`), decorative: the key carries the label. */
export const CloseIcon = ({ className = "h-4 w-4", title: _title, ...props }: IconProps) => (
  <X className={className} strokeWidth={ICON_STROKE_WIDTH} aria-hidden {...props} />
);
