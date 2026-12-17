# Rapport d'équilibrage

Généré par `pnpm simulate 1000` : 1000 parties par ligne, bots « normal » qui déduisent parfaitement et annoncent dès qu'un seul code reste possible.
Chaque manche, les bots réservent un signal du radar (un signal déjà réservé compte comme moins intéressant), les conflits se règlent à la roulette, et chacun vote pour la couleur de sa balise la plus incertaine.
« régulière » : motif fixe de couleurs (vague de 8) et de lunes (cycle de 3) ; « aléatoire » : tirés au hasard à chaque partie.
Des humains mettront plus de manches ; ce qui compte ici, c'est que la durée reste stable quelle que soit la taille de la table.

| Table | Joueurs | Signaux | 1er décodage (médiane) | 1er décodage (10e – 90e centile) | Manches jouées (médiane) | Parties allant aux annonces finales |
| --- | --- | --- | --- | --- | --- | --- |
| régulière | 2 | 48 | 7 | 6 – 8 | 7 | 0 % |
| régulière | 3 | 48 | 6 | 5 – 6 | 6 | 0 % |
| régulière | 4 | 64 | 6 | 5 – 7 | 6 | 0 % |
| régulière | 5 | 64 | 5 | 4 – 6 | 6 | 0 % |
| régulière | 6 | 80 | 6 | 5 – 6 | 7 | 0 % |
| régulière | 7 | 96 | 6 | 5 – 7 | 7 | 0 % |
| régulière | 8 | 96 | 5 | 5 – 6 | 6 | 0 % |
| aléatoire | 2 | 48 | 7 | 6 – 9 | 7 | 0 % |
| aléatoire | 3 | 48 | 6 | 4 – 7 | 6 | 0 % |
| aléatoire | 4 | 64 | 6 | 5 – 7 | 6 | 0 % |
| aléatoire | 5 | 64 | 5 | 4 – 6 | 7 | 0 % |
| aléatoire | 6 | 80 | 6 | 5 – 7 | 7 | 0 % |
| aléatoire | 7 | 96 | 6 | 5 – 7 | 7 | 0 % |
| aléatoire | 8 | 96 | 6 | 5 – 6 | 6 | 0 % |
