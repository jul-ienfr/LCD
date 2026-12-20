import { fail, isRedirect, redirect } from "@sveltejs/kit";
import { ChangerActifUtilisateur } from "@/application/use-cases/changer-actif-utilisateur";
import { ChangerRoleUtilisateur } from "@/application/use-cases/changer-role-utilisateur";
import { CreerUtilisateur } from "@/application/use-cases/creer-utilisateur";
import { ReinitialiserDeuxFacteurs } from "@/application/use-cases/reinitialiser-deux-facteurs";
import { ReinitialiserMotDePasse } from "@/application/use-cases/reinitialiser-mot-de-passe";
import { ErreurMetier } from "@/domain/erreurs";
import { bornerPage, nombreDePages } from "@/domain/pagination";
import {
  LIBELLES_ROLE,
  ROLES_UTILISATEUR,
  assuranceRcValide,
  joursAvantExpirationRc,
  libelleRole,
} from "@/domain/utilisateur";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleUserRepository } from "@/infrastructure/db/repositories/user-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { traductionsAdministration } from "@/lib/i18n-administration";
import { traductionsPerimetre } from "@/lib/i18n-perimetre";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { logErreur } from "@/lib/logger";
import { exigerConfirmation } from "@/lib/server/confirmation";
import {
  estSuperAdmin,
  requireRole,
  tenantIdDeSession,
} from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

function roleActeur(session: {
  user: { role?: string | null; email?: string | null };
}): string {
  return estSuperAdmin(session) ? "super_admin" : (session.user.role ?? "");
}

function emailDejaUtilise(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const t = traductionsAdministration(langue);
  const session = requireRole(event, ["admin"]);
  const tenantId = tenantIdDeSession(session);
  const params = event.url.searchParams;
  const recherche = (params.get("q") ?? "").trim().slice(0, 100);
  // FR-026 : la liste des comptes est bornee cote SQL. Aucun ecran ne charge
  // le tenant entier — 750 comptes de recette suffisaient a figer la page.
  const borne = bornerPage(Number.parseInt(params.get("page") ?? "1", 10));
  const repo = new DrizzleUserRepository();
  // Un compte ciblé (créé, modifié, ou venant d'une autre page) est ramené
  // sous les yeux de l'admin : les actions redirigent ici avec son `compte=`,
  // et la page contenant ce compte est affichée à sa place. Sans quoi un
  // nouvel arrivant se perdrait en page 12 d'une liste de 750 comptes.
  const cible = (params.get("compte") ?? "").trim() || null;
  // FR-039 : une confirmation en cours porte `cible=<id>` dans l'URL. La ligne
  // visée doit être affichée pour que la zone de confirmation apparaisse sous
  // les yeux de l'admin, même si le compte est en page 12 sur 16.
  const visee = cible ?? ((params.get("cible") ?? "").trim() || null);
  const rang = visee ? await repo.rangDuCompte(tenantId, visee, recherche || undefined) : null;
  const [total, actifs, admins] = await Promise.all([
    repo.compter(tenantId, recherche ? { recherche } : {}),
    repo.compter(tenantId, { actif: true }),
    repo.compter(tenantId, { actif: true, role: "admin" }),
  ]);
  const pages = nombreDePages(total, borne.taille);
  const pageVisee =
    rang === null ? borne.page : Math.floor(rang / borne.taille) + 1;
  const pageCourante = Math.min(Math.max(1, pageVisee), pages);
  const utilisateurs = await repo.listerPage(tenantId, {
    recherche: recherche || undefined,
    limite: borne.taille,
    decalage: (pageCourante - 1) * borne.taille,
  });
  // Le compte cible (juste cree, ou vise par une action) remonte en tete de
  // la page affichee : visible sans chercher, meme en page 12 sur 750.
  const tries = [...utilisateurs].sort((a, b) => {
    const soiA = a.id === session.user.id ? 0 : 1;
    const soiB = b.id === session.user.id ? 0 : 1;
    const viseeA = visee && a.id === visee ? 0 : 1;
    const viseeB = visee && b.id === visee ? 0 : 1;
    return (
      soiA - soiB ||
      viseeA - viseeB ||
      a.name.localeCompare(b.name) ||
      a.email.localeCompare(b.email)
    );
  });
  const aujourdHui = new Date().toISOString().slice(0, 10);
  // Message rejoue apres la redirection d'une action (FR-026 : la page qui
  // contient le compte vise est reaffichee, pas la page 1, et le message de
  // l'action doit survivre au rechargement — d'ou `ok=<geste>` dans l'URL).
  const compteVise = cible
    ? (tries.find((utilisateur) => utilisateur.id === cible) ?? null)
    : null;
  function messageRejoue(): string | null {
    if (!compteVise) return null;
    const email = compteVise.email;
    switch (params.get("ok")) {
      case "creation":
        return tf(t.uCompteCree, { email }, langue);
      case "actif":
        return tf(t.uCompteReactive, { email }, langue);
      case "desactiver":
        return tf(t.uCompteDesactive, { email }, langue);
      case "role":
        // Le rôle se lit ici comme un nom commun : « changé en comptable ».
        return tf(
          t.uRoleChange,
          {
            email,
            role: (t.roles[compteVise.role] ?? libelleRole(compteVise.role)).toLowerCase(),
          },
          langue,
        );
      case "motdepasse":
        return tf(t.uMdpReinit, { email }, langue);
      case "rc":
        return compteVise.rcExpireLe
          ? tf(t.uRcValable, { email, date: compteVise.rcExpireLe }, langue)
          : tf(t.uRcRetiree, { email }, langue);
      default:
        return null;
    }
  }
  const message = messageRejoue();

  function lien(numero: number): string {
    const query = new URLSearchParams();
    if (recherche) query.set("q", recherche);
    // Le compte cible reste dans l'URL : un rechargement ou un changement de
    // page continue de le ramener sous les yeux de l'admin.
    if (cible) query.set("compte", cible);
    query.set("page", String(numero));
    return `/hote/utilisateurs?${query.toString()}`;
  }

  return {
    langue,
    t,
    utilisateurs: tries.map((utilisateur) => ({
      id: utilisateur.id,
      name: utilisateur.name,
      email: utilisateur.email,
      role: utilisateur.role,
      roleLibelle: t.roles[utilisateur.role] ?? libelleRole(utilisateur.role),
      actif: utilisateur.actif,
      twoFactorEnabled: Boolean(utilisateur.deuxFacteurs),
      soi: utilisateur.id === session.user.id,
      rcExpireLe: utilisateur.rcExpireLe ?? null,
      rcValide: assuranceRcValide(utilisateur.rcExpireLe, aujourdHui),
      rcJours: joursAvantExpirationRc(utilisateur.rcExpireLe, aujourdHui),
    })),
    total,
    actifs,
    admins,
    recherche,
    compte: cible,
    message,
    pages,
    pageCourante,
    lienPrecedent: pageCourante > 1 ? lien(pageCourante - 1) : null,
    lienSuivant: pageCourante < pages ? lien(pageCourante + 1) : null,
    roles: ROLES_UTILISATEUR.map((role) => ({
      id: role,
      label: t.roles[role] ?? LIBELLES_ROLE[role],
    })),
    deuxfacteurs: event.url.searchParams.get("deuxfacteurs"),
  };
};

export const actions = {
  creer: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsAdministration(langue);
    const donnees = await event.request.formData();
    try {
      const utilisateur = await new CreerUtilisateur(
        new DrizzleUserRepository(),
      ).executer({
        tenantId,
        name: texte(donnees, "name"),
        email: texte(donnees, "email"),
        role: texte(donnees, "role"),
        password: String(donnees.get("password") ?? ""),
        acteurRole: roleActeur(session),
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "utilisateur.creer",
          cible: utilisateur.id,
          payload: { role: utilisateur.role },
        }),
      );
      // La liste est paginee (FR-026) : redirection vers la page qui contient
      // le compte cree, le message etant rejoue par le load (`ok=creation`).
      redirect(
        303,
        `/hote/utilisateurs?compte=${utilisateur.id}&ok=creation`,
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) return fail(400, { message: error.message });
      if (emailDejaUtilise(error)) {
        return fail(400, { message: t.uEmailDejaUtilise });
      }
      logErreur("utilisateurs.creer", error, { tenantId });
      return fail(500, { message: t.erreurInattendue });
    }
  },

  actif: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsAdministration(langue);
    const donnees = await event.request.formData();
    const id = texte(donnees, "userId");
    const actif = texte(donnees, "actif") === "true";

    // FR-039 : désactiver un compte ferme ses sessions et lui coupe l'accès —
    // geste destructeur, donc confirmation en deux étapes. Réactiver reste
    // immédiat (aucune donnée n'est perdue).
    if (!actif) {
      exigerConfirmation(donnees, {
        action: "actif",
        jeton: "desactiver",
        retour: "/hote/utilisateurs",
        cible: id,
      });
    }

    try {
      const utilisateur = await new ChangerActifUtilisateur(
        new DrizzleUserRepository(),
      ).executer({
        tenantId,
        id,
        actif,
        acteurId: session.user.id,
        acteurRole: roleActeur(session),
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: actif ? "utilisateur.activer" : "utilisateur.desactiver",
          cible: utilisateur.id,
          payload: { role: utilisateur.role },
        }),
      );
      redirect(
        303,
        `/hote/utilisateurs?compte=${id}&ok=${actif ? "actif" : "desactiver"}`,
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) return fail(400, { message: error.message });
      logErreur("utilisateurs.actif", error, { tenantId, id });
      return fail(500, { message: t.erreurInattendue });
    }
  },

  role: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsAdministration(langue);
    const donnees = await event.request.formData();
    const id = texte(donnees, "userId");
    try {
      const utilisateur = await new ChangerRoleUtilisateur(
        new DrizzleUserRepository(),
      ).executer({
        tenantId,
        id,
        role: texte(donnees, "role"),
        acteurId: session.user.id,
        acteurRole: roleActeur(session),
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "utilisateur.role",
          cible: utilisateur.id,
          payload: { role: utilisateur.role },
        }),
      );
      redirect(303, `/hote/utilisateurs?compte=${id}&ok=role`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) return fail(400, { message: error.message });
      logErreur("utilisateurs.role", error, { tenantId, id });
      return fail(500, { message: t.erreurInattendue });
    }
  },

  motdepasse: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsAdministration(langue);
    const donnees = await event.request.formData();
    const id = texte(donnees, "userId");
    const password = String(donnees.get("password") ?? "");
    const confirmation = String(donnees.get("confirmation") ?? "");
    if (password !== confirmation) {
      return fail(400, { message: t.uMdpDifferent });
    }
    if (id === session.user.id) {
      return fail(400, {
        message: t.uPropreCompte,
      });
    }
    try {
      const utilisateur = await new ReinitialiserMotDePasse(
        new DrizzleUserRepository(),
      ).executer({
        tenantId,
        id,
        password,
        acteurRole: roleActeur(session),
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "utilisateur.motdepasse",
          cible: utilisateur.id,
          payload: { role: utilisateur.role },
        }),
      );
      redirect(303, `/hote/utilisateurs?compte=${id}&ok=motdepasse`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) return fail(400, { message: error.message });
      logErreur("utilisateurs.motdepasse", error, { tenantId, id });
      return fail(500, { message: t.erreurInattendue });
    }
  },

  rc: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsAdministration(langue);
    const donnees = await event.request.formData();
    const id = texte(donnees, "userId");
    const valeur = texte(donnees, "rcExpireLe");
    const rcExpireLe = valeur || null;
    if (rcExpireLe && !/^\d{4}-\d{2}-\d{2}$/.test(rcExpireLe)) {
      return fail(400, { message: t.uRcInvalide });
    }
    try {
      const utilisateur = await new DrizzleUserRepository().definirRcExpireLe(
        tenantId,
        id,
        rcExpireLe,
      );
      if (!utilisateur) {
        return fail(404, {
          message: traductionsPerimetre(langue).erreurCompte,
        });
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "utilisateur.rc",
          cible: utilisateur.id,
          payload: { rcExpireLe },
        }),
      );
      redirect(303, `/hote/utilisateurs?compte=${id}&ok=rc`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("utilisateurs.rc", error, { tenantId, id });
      return fail(500, { message: t.erreurInattendue });
    }
  },

  deuxfacteurs: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsAdministration(langue);
    const donnees = await event.request.formData();
    const id = texte(donnees, "userId");
    try {
      const utilisateur = await new ReinitialiserDeuxFacteurs(
        new DrizzleUserRepository(),
      ).executer({
        tenantId,
        id,
        acteurId: session.user.id,
        acteurRole: roleActeur(session),
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "utilisateur.2fa",
          cible: utilisateur.id,
          payload: {},
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) return fail(400, { message: error.message });
      logErreur("utilisateurs.2fa", error, { tenantId, id });
      return fail(500, { message: t.erreurInattendue });
    }
    // Le compte vise reste dans l'URL : la confirmation s'affiche sur la page
    // qui le contient, et la ligne reste sous les yeux de l'admin ensuite.
    redirect(303, `/hote/utilisateurs?compte=${id}&deuxfacteurs=ok`);
  },
} satisfies Actions;
