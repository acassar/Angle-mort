# Rapport d'équilibrage

Généré par `pnpm simulate 1000` : 1000 parties par ligne, bots « normal » qui déduisent parfaitement et annoncent dès qu'un seul code reste possible.
Des humains mettront plus de manches ; ce qui compte ici, c'est que la durée reste stable quelle que soit la taille de la table.

| Paquet | Joueurs | Signaux | 1er décodage (médiane) | 1er décodage (10e – 90e centile) | Manches jouées (médiane) | Parties allant aux annonces finales |
| --- | --- | --- | --- | --- | --- | --- |
| adapté | 2 | 48 | 8 | 6 – 12 | 8 | 3 % |
| adapté | 3 | 48 | 7 | 5 – 9 | 7 | 0 % |
| adapté | 4 | 48 | 6 | 5 – 8 | 6 | 0 % |
| adapté | 5 | 60 | 7 | 5 – 9 | 10 | 4 % |
| adapté | 6 | 60 | 6 | 5 – 8 | 8 | 1 % |
| adapté | 7 | 72 | 7 | 6 – 9 | 9 | 1 % |
| adapté | 8 | 72 | 7 | 5 – 8 | 8 | 0 % |
| fixe à 48 | 6 | 48 | 5 | 3 – 6 | 6 | 0 % |
| fixe à 48 | 8 | 48 | 3 | 2 – 4 | 4 | 0 % |
