# THEBEST237 · Together We thrive

Code source de l’application communautaire, exporté à partir de la version 14.
Le dépôt s’appelle **thebest207** ; le nom de l’application reste **THEBEST237**.
Interface français/anglais, sur ordinateur, tablette et téléphone.

Cette édition commence avec une **base vide**. Elle ne contient ni classeur, ni fiche
nominative, ni journal financier réel, ni règlement privé, ni clé de service.
Elle n’est pas reliée à la base du site hébergé. Les données de démonstration et les
données de test sont fictives. Le dépôt n’active aucun déploiement automatique.

## Version 14

Le bloc **Décisions du bureau** centralise les changements de durée, les permutations de séances, les habilitations et la politique de crédit. Le calendrier et les paramètres renvoient aux contrôles correspondants. Les droits sont vérifiés côté serveur.

- Un échange conserve les demi-parts groupées. Pour les cycles tirés avec engagements connus, la simulation compare les soldes prévisionnels à chaque collecte. Un échange qui crée ou aggrave un déficit est refusé. La projection ne garantit pas les encaissements réels.
- Sur un cycle importé verrouillé, la présidence peut confirmer un rang signalé avec une référence de procès-verbal. Ni la date, ni le bénéficiaire, ni l’historique financier ne sont réécrits.
- Les pages ouvertes et visibles vérifient la version commune toutes les 20 secondes, au retour au premier plan et au rétablissement de la connexion. Les onglets envoient un signal sans données personnelles. Une saisie en attente peut différer la mise à jour : copier le brouillon avant de recharger. Un changement de rôle ou de compte réinitialise la vue. La démonstration reste isolée.

## Version 13

Le centre de commande est la page d’accueil du bureau. Il regroupe le calendrier, les tâches, le suivi des engagements et les contrôles de clôture. Les membres conservent leur portail individuel.

1. Préparer le cycle suivant, vérifier les participants, les parts et les groupes. Contrôler les 20 séances et les 3 AGE puis enregistrer la préparation.
2. Clôturer les séances et rapprocher les opérations du cycle précédent. La présidence peut alors archiver ce cycle.
3. La présidence ouvre la dernière préparation enregistrée et approuve les règles. Toute correction du cycle provisoire impose une nouvelle validation.
4. Effectuer le tirage à partir de l’AGE d’ouverture. Les pages lisent le même registre et la même grille de montants. Les simulations et les prévisions ne créent pas de recettes.

## Version 12

- Le portail `/inscription` permet de demander le rattachement à un dossier existant ou une nouvelle adhésion. La présidence ou le secrétariat vérifie et valide la demande. Le code membre seul ne donne aucun accès.
- L’espace personnel regroupe les rangs, le calendrier, les demandes de prêt, les paiements et les communications. Le formulaire de prêt distingue capital, retenue à la source et net reçu.
- La feuille de séance ordonne les membres par premier rang et affiche les passages multiples. Les permutations se terminent à la clôture de la troisième tontine ordinaire, au plus tard à la limite des deux premiers mois. Les AGE ne comptent pas.
- Les tests de rapprochement utilisent un classeur fictif. Les divergences de rang sont signalées sans modifier les écritures.

## Démarrage local

Utiliser Node.js 24, pnpm 11.25.0 et un terminal dans le dossier contenant package.json.
Pour une nouvelle installation, exécuter :

```sh
pnpm install --frozen-lockfile
pnpm run db:local
pnpm dev
```

La commande **db:local** applique la migration initiale à une base D1 locale vierge ;
ne la lancer qu’une fois par base. Le serveur de développement utilise normalement
http://localhost:5173. Choisir la démonstration ou se connecter localement avec
l’identité de développement simulée. La première initialisation crée la présidence.
Utiliser uniquement des données fictives dans cet environnement.

```sh
pnpm test
pnpm run typecheck
pnpm run build
```

Les tests du domaine utilisent le support TypeScript de Node, sans appels aux
prestataires de paiement. Les tests d’import reconstruisent deux classeurs fictifs,
y compris des anomalies volontaires, indépendamment des données privées.

## Repères dans le projet

| Dossier | Contenu |
| --- | --- |
| app/ | Interface, portail des membres, séances, administration, historiques, rapports |
| app/api/ | Contrôles d’accès et opérations du serveur |
| lib/domain.ts, lib/meetings.ts | Règles, cotisations, séances, bénéficiaires, journal |
| lib/credit.ts, lib/gold*.ts | Capacité, validation, prêts, intérêts et rapprochement GOLD |
| lib/sources/ | Import, reprise, contrôles et corrections traçables |
| lib/payments/ | Stripe, PayPal, rapprochement et reçus |
| db/, drizzle/ | Schéma et migrations D1 ; pièces et archives dans R2 |
| tests/ | Tests automatisés et exemples synthétiques |

Une part par défaut représente 1 000 USD à chacune des 20 séances ordinaires.
Le cycle comporte trois AGE. Lors d’un nouveau prêt de 1 000 USD, les intérêts
de 50 USD sont retenus à la source, 950 USD sont décaissés et le principal de
1 000 USD reste à rembourser. Les intérêts perçus sont répartis à l’AGE :
80 % pour les avoirs GOLD vérifiés et 20 % pour la gestion. Le code conserve
le traitement distinct des anciens prêts.

## Réintégrer les sources dans un environnement privé

1. Avec les droits du bureau financier, exporter **Archive complète** dans
   la rubrique des sources de l’application d’origine (GET /api/sources?mode=export).
   Placer ce JSON dans un répertoire confidentiel **hors du dépôt** et le nommer
   `source-manifest.json`. Le format attendu est SourceArchive dans lib/sources/model.ts.
   Pour le règlement, utiliser le texte UTF-8 `reglement.txt` dans ce même dossier.
2. Dans un espace de construction privé uniquement, définir la variable
   `THEBEST_PRIVATE_DIR` sur le chemin absolu du dossier. La conserver durant toutes
   les commandes qui préparent les données, contrôlent les types ou construisent le site.
   Exécuter `pnpm run prepare:data` puis `pnpm run build`. Les modules serveur
   générés sont ignorés par Git. Sans la variable, ils sont régénérés vides.
   Ne jamais publier les dossiers de construction, les caches ou les fichiers générés.
3. Initialiser la nouvelle instance en accès restreint. La reprise des classeurs vise
   les cycles 2025–2026 et 2026–2027. Vérifier les identités et rapprocher les avoirs
   avec le bureau avant de valider les soldes. Le fichier data/workbook-audit.ts
   décrit la structure historique étudiée ; ce n’est pas un audit des écritures en direct.

L’archive des sources est distincte des opérations enregistrées ensuite dans l’application.
Pour conserver celles-ci, prévoir séparément une sauvegarde protégée de la base D1,
des objets R2 et des paramètres. L’export du journal (GET /api/export) n’est
pas un fichier source-manifest.json. Ne pas remplacer la base existante.

Le script Python scripts/analyze-sources.py correspond à l’analyse spécifique des deux
modèles historiques. Il lit des classeurs déjà convertis en JSON dans .private/
(history-workbook.json et live-workbook.json, plus aliases.json si nécessaire).
Il n’est pas requis pour exécuter l’application ni pour réutiliser l’export complet.

## Hébergement et services

La cible d’origine est un Worker Vinext/React avec D1 (DB), R2 (BUCKET) et
authentification fournie par Sites. Le manifeste .openai/hosting.json ne contient
aucun identifiant du site de production. Attribuer à une nouvelle instance son propre
identifiant et ses propres ressources. GitHub Pages ne peut pas exécuter ces routes serveur.

Pour un autre hébergeur, adapter app/chatgpt-auth.ts à une identité vérifiée côté serveur.
Les en-têtes d’identité de Sites ne doivent provenir que d’une passerelle de confiance
qui supprime les valeurs reçues du client. Réserver la première connexion à la présidence.
Le serveur local et son authentification simulée ne doivent pas être exposés sur Internet.

Configurer les secrets dans l’environnement sécurisé de l’hébergeur (voir .env.example).
Les courriels, les paiements réels et les notifications des prestataires nécessitent
une configuration distincte, des autorisations et des tests des webhooks signés.
Les fichiers de licence des composants tiers sont conservés dans build/ et vendor/.

**THEBEST237    Together We thrive**
