import { AssociateGuideButton } from "@/components/dashboard/associate-guide-button";
import { DashboardHomeLink } from "@/components/dashboard/dashboard-home-link";
import { SettingsGearLink } from "@/components/dashboard/settings-gear-link";

const onBrandIconClass =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white";

/** Guida · Dashboard · Impostazioni (icone compatte per header mobile/app). */
export function AssociateHeaderNav({
  variant = "default",
}: {
  variant?: "default" | "onBrand";
}) {
  const iconClass = variant === "onBrand" ? onBrandIconClass : undefined;

  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <AssociateGuideButton className={iconClass} />
      <DashboardHomeLink className={iconClass} />
      <SettingsGearLink className={iconClass} />
    </div>
  );
}