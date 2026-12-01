import type { StockageFichiers } from "@/application/ports/stockage";
import { creerStockageLocal } from "@/infrastructure/adapters/stockage-local";
import { creerStockageS3 } from "@/infrastructure/adapters/stockage-s3";
import { env } from "@/lib/env";

let instance: StockageFichiers | null = null;

/**
 * Point unique de sélection du stockage.
 *
 * - `STOCKAGE_BACKEND=local` (défaut) : volume persistant du serveur ;
 * - `STOCKAGE_BACKEND=s3` : S3-compatible (R2, OVH, Scaleway, MinIO, S3),
 *   signature SigV4 calculée localement, aucun SDK.
 *
 * Le choix se fait ici uniquement : ni le domaine, ni les cas d'usage, ni les
 * routes ne connaissent le backend.
 */
export function stockageFichiers(): StockageFichiers {
  instance ??= creerStockage();
  return instance;
}

function creerStockage(): StockageFichiers {
  if (env.STOCKAGE_BACKEND === "s3") {
    return creerStockageS3({
      endpoint: env.S3_ENDPOINT,
      seau: env.S3_BUCKET,
      region: env.S3_REGION,
      identifiants: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
      pathStyle: env.S3_FORCE_PATH_STYLE,
    });
  }
  return creerStockageLocal(env.STOCKAGE_LOCAL_DIR);
}

/** Réinitialise l'instance (tests uniquement). */
export function reinitialiserStockage(): void {
  instance = null;
}
