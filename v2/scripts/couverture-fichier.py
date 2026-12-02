import json
import os

CHEMIN = "tmp-cov2/coverage-final.json"
CIBLE = os.environ.get("CIBLE", "")
donnees = json.load(open(CHEMIN, encoding="utf-8"))
for fichier, valeurs in donnees.items():
    if CIBLE and CIBLE not in fichier:
        continue
    lignes = sorted(
        {
            valeurs["statementMap"][cle]["start"]["line"]
            for cle, compte in valeurs["s"].items()
            if compte == 0
        }
    )
    branches = []
    for cle, comptes in valeurs["b"].items():
        for index, compte in enumerate(comptes):
            if compte == 0:
                emplacement = valeurs["branchMap"][cle]
                branches.append((emplacement["loc"]["start"]["line"], emplacement["type"]))
    print(os.path.basename(fichier))
    print("  lignes:", lignes)
    print("  branches:", sorted(set(branches)))