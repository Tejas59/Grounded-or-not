import { LoaderCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { DocumentStatus } from "@/types/documents";
import type { StatusBadgeProps } from "@/types/document-components";

const config: Record<
  DocumentStatus,
  { label: string; variant: "outline" | "secondary" | "destructive"; className?: string }
> = {
  PROCESSING: { label: "Processing", variant: "outline", className: "border-amber-300 text-amber-800" },
  READY: { label: "Ready", variant: "outline", className: "border-emerald-300 text-emerald-800" },
  FAILED: { label: "Failed", variant: "destructive" },
  DELETING: { label: "Deleting", variant: "secondary" },
};

export const StatusBadge = ({ status }: StatusBadgeProps) => {
  const { label, variant, className } = config[status];
  return (
    <Badge variant={variant} className={className}>
      {status === "PROCESSING" && <LoaderCircle data-icon="inline-start" className="animate-spin" />}
      {label}
    </Badge>
  );
};
