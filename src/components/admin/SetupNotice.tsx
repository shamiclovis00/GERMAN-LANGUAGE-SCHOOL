import { Wrench } from "lucide-react";

/** Shown when a feature's database tables have not been created yet. */
export default function SetupNotice({ feature }: { feature: string }) {
  return (
    <div role="status" className="bg-card rounded-xl shadow-card p-6 text-center max-w-xl mx-auto">
      <Wrench className="w-8 h-8 text-muted-foreground mx-auto mb-3" aria-hidden="true" />
      <h2 className="font-display text-lg font-bold text-foreground mb-1">{feature} is not set up yet</h2>
      <p className="text-sm text-muted-foreground">
        The database tables for this feature have not been added. Nothing is broken and no data is affected; this
        section starts working once the approved database update is applied.
      </p>
    </div>
  );
}
