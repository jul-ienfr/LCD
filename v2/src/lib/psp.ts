export type Psp = "stripe" | "stancer" | "mollie" | "btcpay";

export type ModePsp = "carte" | "crypto" | "sepa";

export interface PspInfo {
  libelle: string;
  modes: ModePsp[];
  /** Un adaptateur est branché dans `src/infrastructure/adapters`. */
  implemente: boolean;
}

export const PSPS: Record<Psp, PspInfo> = {
  stripe: { libelle: "Stripe", modes: ["carte", "sepa"], implemente: true },
  stancer: { libelle: "Stancer", modes: ["carte", "sepa"], implemente: false },
  mollie: { libelle: "Mollie", modes: ["carte", "sepa"], implemente: false },
  btcpay: { libelle: "BTCPay", modes: ["crypto"], implemente: true },
};

export function estPsp(valeur: string): valeur is Psp {
  return valeur in PSPS;
}
