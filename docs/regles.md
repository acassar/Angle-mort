# Règles d'Angle Mort (v1)

Jeu de déduction en temps réel pour 2 à 8 joueurs. Chacun voit le code des autres, jamais le sien.

## Matériel
- Signaux numérotés de 1 à N, chaque numéro unique. Chaque signal a une **fréquence** (rouge, ambre, vert, bleu, en nombre égal) et une **phase** (nouvelle lune, demi-lune, pleine lune).
- Réglage « couleurs et lunes » :
  - **régulières** (par défaut) : motif fixe, le même à chaque partie. Couleurs en vague de 8 (rouge, ambre, vert, bleu, bleu, vert, ambre, rouge, puis on recommence), lunes en cycle de 3 (nouvelle, demi, pleine). Chaque couleur compte autant de pairs que d'impairs et autant de chaque phase.
  - **aléatoires** : tirées au hasard à chaque partie.
- La table des signaux (fréquence et phase de chaque numéro) est **publique** : elle s'affiche dans le carnet.
- Chaque joueur reçoit 4 balises, une par fréquence, rangées par numéro croissant. Il connaît la fréquence de chacune de ses balises, pas leur numéro.

| Joueurs | Signaux par fréquence | N |
| --- | --- | --- |
| 2 et 3 | 12 | 48 |
| 4 et 5 | 16 | 64 |
| 6 | 20 | 80 |
| 7 et 8 | 24 | 96 |

Le paquet grossit avec la table : chaque manche, chaque joueur peut retirer un signal du radar, et la pioche doit tenir 7 à 8 manches.

## Déroulement
1. Le radar garde **un signal de plus que de joueurs** (x + 1).
2. Pendant la manche (60 secondes par défaut, de 30 s à 2 min, ou sans limite), chaque joueur choisit **une** action :
   - **Situer** un signal du radar : combien de ses balises sont plus petites que ce signal.
   - **Comparer** un signal du radar avec une de ses balises : même phase ou non.

   Chaque action **réserve** le signal : tout le monde voit qui veut quel signal. On peut changer d'avis jusqu'à la clôture.
   (L'action Écho, qui donnait la parité d'une balise, a été retirée : trop forte.)
3. Clôture : la manche se termine à la fin du chrono, ou après une **phase de confirmation** de 3 secondes quand tout le monde a choisi (sans limite de temps : uniquement ainsi). Pendant la confirmation, toucher un autre signal change directement son choix, sans relancer les 3 secondes.
   - Si plusieurs joueurs ont réservé le même signal, une **roulette** désigne celui qui le prend. Les autres reçoivent au hasard un signal du radar que personne n'a réservé (sinon de la pioche), et leur action s'applique à ce signal ; l'app leur montre ce signal quelques secondes.
   - Les signaux pris partent aux **archives** (visibles). Ceux que personne n'a pris restent sur le radar.
   - Le radar est complété jusqu'à x + 1 avec des signaux tirés au hasard dans la pioche ; ils brillent quelques secondes à leur arrivée.
4. Les réponses sont privées et arrivent à la clôture, après la roulette s'il y en a une. Comparer s'affiche sur la balise : coche verte (même phase) ou croix rouge. Quand radar et pioche sont vides, on passe aux annonces finales.

## Annonce « Décoder »
- Possible à tout moment : le joueur donne ses 4 numéros. La première annonce juste gagne.
- Ratée : l'app dit combien de numéros sont justes ; le joueur est brouillé (ni action ni annonce) pour le reste de la manche et les 2 suivantes. Un 2e échec l'élimine.
- À partir de 5 joueurs, la partie continue jusqu'à 3 décodeurs (podium).
- Après 20 manches, ou si radar et pioche sont vides : chaque joueur encore en course fait une annonce finale, et la partie se termine quand tous ont annoncé. Classement : décodeurs dans l'ordre, puis nombre de balises justes de l'annonce finale, éliminés en dernier.

L'équilibrage est vérifié par simulation : voir [equilibrage.md](equilibrage.md).
