export interface AbonnementPushStocke {
  id: string;
  tenantId: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface EnregistrerAbonnementPushData {
  tenantId: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
}

export interface PushSubscriptionRepository {
  /** Un endpoint est unique : un ré-abonnement met à jour le propriétaire. */
  enregistrer(data: EnregistrerAbonnementPushData): Promise<void>;
  supprimer(
    tenantId: string,
    userId: string,
    endpoint: string,
  ): Promise<boolean>;
  listerParTenant(tenantId: string): Promise<AbonnementPushStocke[]>;
  supprimerParEndpoint(tenantId: string, endpoint: string): Promise<void>;
}
