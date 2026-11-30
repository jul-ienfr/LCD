import { LANGUES, type Langue } from "./i18n";

export const LANGUES_STAFF = LANGUES;

export interface TraductionsConnexion {
  espacePro: string;
  bonRetour: string;
  intro: string;
  email: string;
  motDePasse: string;
  captchaTitre: string;
  captchaResultat: string;
  seConnecter: string;
  oublie: string;
  lienMagiqueTitre: string;
  lienMagiqueIntro: string;
  lienMagiqueEnvoyer: string;
  lienMagiqueEnvoye: string;
  lienMagiqueEmailInvalide: string;
  lienMagiqueTrop: string;
  lienMagiqueIndisponible: string;
  footer: string;
  succesReinitialise: string;
  erreurAcces: string;
  erreurSession: string;
  erreurCaptcha: string;
}

const FR: TraductionsConnexion = {
  espacePro: "Espace professionnel",
  bonRetour: "Bon retour.",
  intro:
    "Connectez-vous pour gérer les séjours, les ménages et la facturation.",
  email: "E-mail",
  motDePasse: "Mot de passe",
  captchaTitre: "Vérification anti-robot",
  captchaResultat: "Résultat en chiffres",
  seConnecter: "Se connecter",
  oublie: "Mot de passe oublié ?",
  lienMagiqueTitre: "Connexion sans mot de passe",
  lienMagiqueIntro:
    "Recevez un lien à usage unique, valable 15 minutes. Aucun mot de passe à retenir.",
  lienMagiqueEnvoyer: "Recevoir un lien de connexion",
  lienMagiqueEnvoye:
    "Si un compte existe pour cette adresse, un lien de connexion vient d’être envoyé. Vérifiez votre boîte de réception.",
  lienMagiqueEmailInvalide: "Adresse e-mail invalide.",
  lienMagiqueTrop: "Trop de demandes. Réessayez dans une minute.",
  lienMagiqueIndisponible:
    "Envoi impossible pour le moment. Utilisez votre mot de passe.",
  footer: "Connexion sécurisée · 2FA disponible · Suivi soumis à votre consentement.",
  succesReinitialise:
    "Votre mot de passe a été modifié. Connectez-vous avec votre nouveau mot de passe.",
  erreurAcces: "Accès refusé : cette page est réservée à un rôle autorisé.",
  erreurSession: "Votre session a expiré. Reconnectez-vous.",
  erreurCaptcha:
    "Vérification anti-robot incorrecte ou expirée. Réessayez.",
};

const EN: TraductionsConnexion = {
  espacePro: "Staff area",
  bonRetour: "Welcome back.",
  intro: "Sign in to manage stays, cleaning and invoicing.",
  email: "Email",
  motDePasse: "Password",
  captchaTitre: "Anti-robot check",
  captchaResultat: "Numeric answer",
  seConnecter: "Sign in",
  oublie: "Forgot your password?",
  lienMagiqueTitre: "Passwordless sign-in",
  lienMagiqueIntro:
    "Receive a single-use link valid for 15 minutes. No password to remember.",
  lienMagiqueEnvoyer: "Send me a sign-in link",
  lienMagiqueEnvoye:
    "If an account exists for this address, a sign-in link has just been sent. Check your inbox.",
  lienMagiqueEmailInvalide: "Invalid email address.",
  lienMagiqueTrop: "Too many requests. Try again in a minute.",
  lienMagiqueIndisponible:
    "Sending is unavailable right now. Use your password instead.",
  footer: "Secure login · 2FA available · Tracking requires your consent.",
  succesReinitialise:
    "Your password has been changed. Sign in with your new password.",
  erreurAcces: "Access denied: this page requires an authorised role.",
  erreurSession: "Your session has expired. Sign in again.",
  erreurCaptcha: "Anti-robot check incorrect or expired. Try again.",
};

const ES: TraductionsConnexion = {
  espacePro: "Área profesional",
  bonRetour: "Bienvenido de nuevo.",
  intro: "Inicie sesión para gestionar estancias, limpieza y facturación.",
  email: "Correo electrónico",
  motDePasse: "Contraseña",
  captchaTitre: "Verificación anti-robot",
  captchaResultat: "Resultado numérico",
  seConnecter: "Iniciar sesión",
  oublie: "¿Ha olvidado su contraseña?",
  lienMagiqueTitre: "Conexión sin contraseña",
  lienMagiqueIntro:
    "Reciba un enlace de un solo uso válido durante 15 minutos. Sin contraseña que recordar.",
  lienMagiqueEnvoyer: "Recibir un enlace de conexión",
  lienMagiqueEnvoye:
    "Si existe una cuenta para esta dirección, se acaba de enviar un enlace de conexión. Revise su bandeja de entrada.",
  lienMagiqueEmailInvalide: "Dirección de correo no válida.",
  lienMagiqueTrop: "Demasiadas solicitudes. Inténtelo de nuevo en un minuto.",
  lienMagiqueIndisponible:
    "El envío no está disponible ahora. Utilice su contraseña.",
  footer: "Conexión segura · 2FA disponible · Seguimiento con su consentimiento.",
  succesReinitialise:
    "Su contraseña ha sido modificada. Inicie sesión con la nueva contraseña.",
  erreurAcces: "Acceso denegado: esta página requiere un rol autorizado.",
  erreurSession: "Su sesión ha caducado. Vuelva a iniciar sesión.",
  erreurCaptcha: "Verificación anti-robot incorrecta o caducada. Inténtelo de nuevo.",
};

const IT: TraductionsConnexion = {
  espacePro: "Area professionale",
  bonRetour: "Bentornato.",
  intro: "Accedi per gestire soggiorni, pulizie e fatturazione.",
  email: "E-mail",
  motDePasse: "Password",
  captchaTitre: "Verifica anti-robot",
  captchaResultat: "Risultato numerico",
  seConnecter: "Accedi",
  oublie: "Password dimenticata?",
  lienMagiqueTitre: "Accesso senza password",
  lienMagiqueIntro:
    "Ricevi un link monouso valido per 15 minuti. Nessuna password da ricordare.",
  lienMagiqueEnvoyer: "Ricevi un link di accesso",
  lienMagiqueEnvoye:
    "Se esiste un account per questo indirizzo, è stato inviato un link di accesso. Controlla la casella di posta.",
  lienMagiqueEmailInvalide: "Indirizzo e-mail non valido.",
  lienMagiqueTrop: "Troppe richieste. Riprova tra un minuto.",
  lienMagiqueIndisponible:
    "Invio non disponibile al momento. Usa la password.",
  footer: "Accesso sicuro · 2FA disponibile · Tracciamento soggetto al consenso.",
  succesReinitialise:
    "La password è stata modificata. Accedi con la nuova password.",
  erreurAcces: "Accesso negato: questa pagina richiede un ruolo autorizzato.",
  erreurSession: "La sessione è scaduta. Accedi di nuovo.",
  erreurCaptcha: "Verifica anti-robot errata o scaduta. Riprova.",
};

const DE: TraductionsConnexion = {
  espacePro: "Profibereich",
  bonRetour: "Willkommen zurück.",
  intro: "Melden Sie sich an, um Aufenthalte, Reinigung und Abrechnung zu verwalten.",
  email: "E-Mail",
  motDePasse: "Passwort",
  captchaTitre: "Anti-Roboter-Prüfung",
  captchaResultat: "Numerisches Ergebnis",
  seConnecter: "Anmelden",
  oublie: "Passwort vergessen?",
  lienMagiqueTitre: "Anmeldung ohne Passwort",
  lienMagiqueIntro:
    "Erhalten Sie einen Einmal-Link, 15 Minuten gültig. Kein Passwort zum Merken.",
  lienMagiqueEnvoyer: "Anmeldelink senden",
  lienMagiqueEnvoye:
    "Falls ein Konto für diese Adresse existiert, wurde soeben ein Anmeldelink gesendet. Prüfen Sie Ihren Posteingang.",
  lienMagiqueEmailInvalide: "Ungültige E-Mail-Adresse.",
  lienMagiqueTrop: "Zu viele Anfragen. Versuchen Sie es in einer Minute erneut.",
  lienMagiqueIndisponible:
    "Versand derzeit nicht möglich. Verwenden Sie Ihr Passwort.",
  footer: "Sichere Anmeldung · 2FA verfügbar · Tracking nur mit Einwilligung.",
  succesReinitialise:
    "Ihr Passwort wurde geändert. Melden Sie sich mit dem neuen Passwort an.",
  erreurAcces: "Zugriff verweigert: Diese Seite erfordert eine autorisierte Rolle.",
  erreurSession: "Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an.",
  erreurCaptcha: "Anti-Roboter-Prüfung falsch oder abgelaufen. Versuchen Sie es erneut.",
};

const DICTIONNAIRES: Record<Langue, TraductionsConnexion> = {
  fr: FR,
  en: EN,
  es: ES,
  it: IT,
  de: DE,
};

export function resoudreLangue(valeur: string | null | undefined): Langue {
  return valeur && (LANGUES as readonly string[]).includes(valeur)
    ? (valeur as Langue)
    : "fr";
}

export function masquerFonctions<T extends object>(dictionnaire: T): T {
  for (const cle of Object.keys(dictionnaire)) {
    const valeur = (dictionnaire as Record<string, unknown>)[cle];
    if (typeof valeur === "function") {
      Object.defineProperty(dictionnaire, cle, { enumerable: false });
    }
  }
  return dictionnaire;
}

export function traductionsConnexion(langue: string): TraductionsConnexion {
  return DICTIONNAIRES[(LANGUES as readonly string[]).includes(langue)
    ? (langue as Langue)
    : "fr"];
}
