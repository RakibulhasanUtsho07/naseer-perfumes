
import type { LucideIcon } from "lucide-react";

type AdminEmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
};

export default function AdminEmptyState({
  icon: Icon,
  title,
  description,
}: AdminEmptyStateProps) {
  return (
    <div className="admin-empty-state">
      <div className="admin-empty-icon">
        <Icon size={25} />
      </div>

      <h3>{title}</h3>

      <p>{description}</p>
    </div>
  );
}
