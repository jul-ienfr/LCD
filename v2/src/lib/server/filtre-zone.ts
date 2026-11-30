import { error } from "@sveltejs/kit";
import { DrizzleZoneRepository } from "@/infrastructure/db/repositories/zone-repository";

/**
 * FR-051 — résout le filtre `?zone=` contre le référentiel du tenant.
 * Une référence absente ou étrangère est refusée au lieu d'élargir silencieusement
 * le rapport à tout le tenant.
 */
export async function resoudreFiltreZone(
  url: URL,
  tenantId: string,
): Promise<{
  zones: { id: string; nom: string }[];
  zoneId: string | undefined;
}> {
  const zones = await new DrizzleZoneRepository().lister(tenantId);
  const demande = url.searchParams.get("zone")?.trim() ?? "";
  if (demande && !zones.some((zone) => zone.id === demande)) {
    error(400, "Zone introuvable pour ce tenant.");
  }
  return {
    zones: zones.map((zone) => ({ id: zone.id, nom: zone.nom })),
    zoneId: demande || undefined,
  };
}
