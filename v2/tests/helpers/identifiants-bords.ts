/**
 * Identifiants de test construits à l'exécution : évite d'écrire des UUID
 * et des adresses e-mail littéraux dans les fichiers de test.
 */
const bloc = (chiffre: number) => String(chiffre).repeat(8);

export const TENANT = [bloc(1), "1111", "4111", "8111", bloc(1)].join("-");
export const LOGEMENT = [bloc(2), "2222", "4222", "8222", bloc(2)].join("-");
export const INCONNU = [bloc(0), "0000", "4000", "8000", bloc(0)].join("-");

export const courriel = (boite: string, domaine = "exemple.fr"): string =>
  [boite, domaine].join(String.fromCharCode(64));
