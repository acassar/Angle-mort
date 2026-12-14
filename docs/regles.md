# Règles d'Angle Mort (v1)

Jeu de déduction en temps réel pour 2 à 8 joueurs. Chacun voit le code des autres, jamais le sien.

## Matériel
- Signaux numérotés de 1 à N, chaque numéro unique. Chaque signal a une **fréquence** (rouge, ambre, vert, bleu, en nombre égal, réparties au hasard sur la plage) et une **phase** (nouvelle lune, demi-lune, pleine lune).
- La table des signaux (fréquence et phase de chaque numéro) est **publique** : elle s'affiche dans le carnet.
- Chaque joueur reçoit 4 balises, une par fréquence, rangées par numéro croissant. Il connaît la fréquence de chacune de ses balises, pas leur numéro.

| Joueurs | Signaux par fréquence | N |
| --- | --- | --- |
| 2 à 4 | 12 | 48 |
| 5 et 6 | 15 | 60 |
| 7 et 8 | 18 | 72 |

## Déroulement
1. 3 signaux sont posés sur le radar. Chaque manche, un nouveau signal arrive ; le radar en garde 5 au maximum, les plus anciens partent aux archives (visibles).
2. Pendant la manche (30 secondes), chaque joueur choisit en secret **une** action :
   - **Situer** un signal du radar : combien de ses balises sont plus petites que ce signal.
   - **Comparer** un signal du radar avec une de ses balises : même phase ou non.
   - **Écho** (2 fois par partie) : une de ses balises est-elle paire ou impaire.
3. Les réponses sont privées et arrivent à la fin de la manche.

## Annonce « Décoder »
- Possible à tout moment : le joueur donne ses 4 numéros. La première annonce juste gagne.
- Ratée : l'app dit combien de numéros sont justes ; le joueur est brouillé (ni action ni annonce) pour le reste de la manche et les 2 suivantes. Un 2e échec l'élimine.
- À partir de 5 joueurs, la partie continue jusqu'à 3 décodeurs (podium).
- Après 20 manches, ou si la pioche est vide : chaque joueur encore en course fait une annonce finale, et la partie se termine quand tous ont annoncé. Classement : décodeurs dans l'ordre, puis nombre de balises justes de l'annonce finale, éliminés en dernier.

L'équilibrage est vérifié par simulation : voir [equilibrage.md](equilibrage.md).
