import json
import os
import sys

CHEMIN = "covfull/coverage-final.json"
donnees = json.load(open(CHEMIN, encoding="utf-8"))
cibles = sys.argv[1:]
for fichier, valeurs in donnees.items():
    relatif = os.path.relpath(fichier, os.getcwd())
    normalise = relatif.replace("\\", "/")
    if cibles and not any(normalise.endswith(c) for c in cibles):
        continue
    lignes = sorted(
        {
            valeurs["statementMap"][cle]["start"]["line"]
            for cle, compte in valeurs["s"].items()
            if compte == 0
        }
    )
    fonctions = [
        (valeurs["fnMap"][cle]["name"], valeurs["fnMap"][cle]["decl"]["start"]["line"])
        for cle, compte in valeurs["f"].items()
        if compte == 0
    ]
    branches = sorted(
        {
            (valeurs["branchMap"][cle]["loc"]["start"]["line"], valeurs["branchMap"][cle]["type"])
            for cle, comptes in valeurs["b"].items()
            for compte in comptes
            if compte == 0
        }
    )
    if not (lignes or fonctions or branches):
        continue
    print(f"--- {normalise}")
    print(f"  lignes: {lignes}")
    if fonctions:
        print(f"  fonctions: {fonctions}")
    print(f"  branches: {branches}")