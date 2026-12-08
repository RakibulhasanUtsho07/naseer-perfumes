import { ArrowUpRight, BadgeCheck, Package, RefreshCcw, Wallet } from "lucide-react";
import { trustHighlights } from "@/config/storefront";

const icons = [BadgeCheck, Package, RefreshCcw, Wallet];

export default function TrustStrip() {
  return (
    <section className="naseer-trust-strip" aria-label="Store information">
      <div className="container-shell naseer-trust-strip__grid">
        {trustHighlights.map((item, index) => {
          const Icon = icons[index] ?? ArrowUpRight;
          return (
            <div className="naseer-trust-strip__item" key={item.label}>
              <Icon size={18} strokeWidth={1.35} aria-hidden="true" />
              <div>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
              {item.state === "pending" && <small>DETAILS PENDING</small>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
