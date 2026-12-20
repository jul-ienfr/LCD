import type {
  CreerLogementData,
  EnregistrementLogementData,
  EnregistrementLogementRepository,
  LogementRepository,
} from "@/application/ports/logement-repository";
import type { Logement } from "@/domain/logement";

export class LogementRepositoryMemoire
  implements LogementRepository, EnregistrementLogementRepository
{
  private readonly logements: Logement[] = [];

  async creer(data: CreerLogementData): Promise<Logement> {
    const maintenant = new Date();
    const logement: Logement = {
      id: crypto.randomUUID(),
      tenantId: data.tenantId,
      code: data.code,
      nom: data.nom,
      adresse: data.adresse,
      capaciteMax: data.capaciteMax ?? null,
      modeReservation: data.modeReservation ?? "instant",
      coproVerifiee: false,
      strategiePrix: "equilibre",
      publication: "brouillon",
      statut: "actif",
      createdAt: maintenant,
      updatedAt: maintenant,
    };
    this.logements.push(logement);
    return logement;
  }

  async listerParTenant(tenantId: string): Promise<Logement[]> {
    return this.logements.filter((l) => l.tenantId === tenantId);
  }

  async trouverParCode(
    tenantId: string,
    code: string,
  ): Promise<Logement | null> {
    return (
      this.logements.find(
        (l) => l.tenantId === tenantId && l.code === code,
      ) ?? null
    );
  }

  async trouverParId(
    tenantId: string,
    id: string,
  ): Promise<Logement | null> {
    return (
      this.logements.find((l) => l.tenantId === tenantId && l.id === id) ??
      null
    );
  }

  async mettreAJourGuide(
    tenantId: string,
    id: string,
    data: {
      checkinHeure: string | null;
      checkinInstructions: string | null;
      wifiSsid: string | null;
      wifiPassword: string | null;
      regles: string | null;
      urgenceTel: string | null;
      guideTexte: string | null;
      guidePartenaireNom: string | null;
      guidePartenaireUrl: string | null;
    },
  ): Promise<Logement | null> {
    const logement = await this.trouverParId(tenantId, id);
    if (!logement) return null;
    Object.assign(logement, {
      checkinHeure: data.checkinHeure ?? undefined,
      checkinInstructions: data.checkinInstructions ?? undefined,
      wifiSsid: data.wifiSsid ?? undefined,
      wifiPassword: data.wifiPassword ?? undefined,
      regles: data.regles ?? undefined,
      urgenceTel: data.urgenceTel ?? undefined,
      guideTexte: data.guideTexte ?? undefined,
      guidePartenaireNom: data.guidePartenaireNom ?? undefined,
      guidePartenaireUrl: data.guidePartenaireUrl ?? undefined,
      updatedAt: new Date(),
    });
    return logement;
  }

  async mettreAJourWifiInvite(
    tenantId: string,
    id: string,
    data: {
      ssid: string;
      cle: string;
      externalId: string | null;
      expireLe: Date | null;
    },
  ): Promise<Logement | null> {
    const logement = await this.trouverParId(tenantId, id);
    if (!logement) return null;
    Object.assign(logement, {
      wifiSsid: data.ssid,
      wifiPassword: data.cle,
      wifiInviteExternalId: data.externalId ?? undefined,
      wifiInviteExpireLe: data.expireLe ?? undefined,
      updatedAt: new Date(),
    });
    return logement;
  }

  async mettreAJourWifiPrincipal(
    tenantId: string,
    id: string,
    data: { ssid: string; password: string },
  ): Promise<Logement | null> {
    const logement = await this.trouverParId(tenantId, id);
    if (!logement) return null;
    Object.assign(logement, {
      wifiPrincipalSsid: data.ssid,
      wifiPrincipalPassword: data.password,
      updatedAt: new Date(),
    });
    return logement;
  }

  async definirCopro(
    tenantId: string,
    id: string,
    verifiee: boolean,
  ): Promise<Logement | null> {
    const logement = await this.trouverParId(tenantId, id);
    if (!logement) return null;
    logement.coproVerifiee = verifiee;
    logement.coproVerifieeLe = verifiee ? new Date() : undefined;
    logement.updatedAt = new Date();
    return logement;
  }

  async definirCutoff(
    tenantId: string,
    id: string,
    jours: number,
  ): Promise<Logement | null> {
    const logement = await this.trouverParId(tenantId, id);
    if (!logement) return null;
    logement.cutoffJours = jours;
    logement.updatedAt = new Date();
    return logement;
  }

  async definirBuffer(
    tenantId: string,
    id: string,
    jours: number,
  ): Promise<Logement | null> {
    const logement = await this.trouverParId(tenantId, id);
    if (!logement) return null;
    logement.bufferJours = jours;
    logement.updatedAt = new Date();
    return logement;
  }

  async changerStatut(
    tenantId: string,
    id: string,
    statut: Logement["statut"],
  ): Promise<Logement | null> {
    const logement = await this.trouverParId(tenantId, id);
    if (!logement) return null;
    logement.statut = statut;
    logement.updatedAt = new Date();
    return logement;
  }

  async changerPublication(
    tenantId: string,
    id: string,
    publication: Logement["publication"],
  ): Promise<Logement | null> {    const logement = await this.trouverParId(tenantId, id);
    if (!logement) return null;
    logement.publication = publication;
    logement.updatedAt = new Date();
    return logement;
  }

  async definirStrategiePrix(
    tenantId: string,
    id: string,
    strategie: Logement["strategiePrix"],
  ): Promise<Logement | null> {
    const logement = await this.trouverParId(tenantId, id);
    if (!logement) return null;
    logement.strategiePrix = strategie;
    logement.updatedAt = new Date();
    return logement;
  }

  async definirEnregistrement(
    tenantId: string,
    id: string,
    data: EnregistrementLogementData,
  ): Promise<Logement | null> {
    const logement = await this.trouverParId(tenantId, id);
    if (!logement) return null;
    logement.numeroEnregistrement = data.numeroEnregistrement;
    logement.enregistrementObligatoire = data.enregistrementObligatoire;
    logement.updatedAt = new Date();
    return logement;
  }
}
