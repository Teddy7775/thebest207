# THEBEST237 · Together We thrive

Code source de l’application communautaire, exporté à partir de la version 21.
Le dépôt s’appelle **thebest207** ; le nom de l’application reste **THEBEST237**.
Interface français/anglais, sur ordinateur, tablette et téléphone.

Cette édition commence avec une **base vide**. Elle ne contient ni classeur, ni fiche
nominative, ni journal financier réel, ni règlement privé, ni clé de service.
Elle n’est pas reliée à la base du site hébergé. Les données de démonstration et les
données de test sont fictives. Le dépôt n’active aucun déploiement automatique.

## Version 21 · Saisie en séance

La feuille distingue séance active et simulation, avec saisie des cotisations et des opérations du jour.

## Version 20 · Journal des opérations et clôture

Les écritures sont conservées en centimes signés. Une séance peut se clôturer avec un report négatif. Les tables sont créées automatiquement au premier accès à la base.

## Version 19 · Report de séance

Les feuilles des responsables financiers recalculent le report à partir des lignes de tontine du classeur contrôlé, puis ajoutent uniquement les opérations confirmées après la date de reprise. Une divergence avec le journal local reste visible. La consultation conserve les rapports d’origine et ne libère aucun fonds. Les tests utilisent exclusivement des données fictives.

## Version 18 · Rapprochement du report antérieur

Le report est recalculé à partir des cotisations et des versements du cycle. Un complément de données de tontine peut mettre à jour des séances vierges après contrôle des totaux. Si la reprise est validée ou si des saisies risquent de se chevaucher, la feuille demande un rapprochement manuel. Le solde de reprise reste indisponible jusqu’à validation. Aucun complément réel n’est inclus dans cet export.

## Version 17 · Feuille de séance et relevé de tontine

- Les bénéficiaires proviennent du calendrier du cycle. Une personne peut recevoir au maximum une part par séance. Les fractions sont conservées.
- Le reliquat cumulé additionne le report et les cotisations créditées, puis soustrait les versements enregistrés. Les demandes en attente restent distinctes. Une AGE ne donne pas lieu à un versement de tontine.
- La seconde validation enregistre la date du paiement et le mode : espèces ou virement bancaire. Aucun virement bancaire n'est initié par cette saisie.
- Les fiches affichent les cotisations, le prochain passage et les montants déjà reçus. Un mode absent dans les anciennes données reste non renseigné.

## Version 16 · Épargne & placements

Le bureau accède aux comptes par le centre de commande. Chaque membre retrouve son solde et ses emprunts dans son portail. Les références du classeur éventuel restent distinctes des fonds disponibles.

- Les prêts mobilisent la trésorerie GOLD puis l’épargne disponible, en respectant la réserve et les retraits en attente. L’épargne volontaire ne constitue pas une garantie personnelle.
- Un principal de 1 000 $ donne 950 $ nets et 1 000 $ à rembourser à la prochaine AGE. Une reconduction exige un nouveau paiement vérifié pour la période suivante.
- La clôture répartit les intérêts effectivement perçus : 4/5 crédités en GOLD au prorata du GOLD et de l’épargne de la veille, 1/5 au fonctionnement. Les arrondis sont répartis au centime. Les dépôts du jour entrent dans la période suivante.
- Les nouveaux prêts exigent une prochaine AGE programmée. Les retraits d’épargne exigent deux cycles, un préavis de 14 jours et une double validation le jour du grand remboursement.

## Version 15 · Accès et confidentialité

**Première installation sur base vide :** ne communiquer l’adresse qu’après l’initialisation. Après connexion, le propriétaire relève son propre identifiant de compte affiché à l’initialisation et configure la variable serveur THEBEST_SETUP_USER_ID dans l’environnement protégé. Recharger, initialiser puis retirer la variable. Le premier visiteur ne peut pas s’attribuer l’administration. Une base déjà initialisée ne nécessite pas ce réglage.

À l’initialisation, le propriétaire devient **secrétaire financier**. Il désigne ensuite la présidente (Centre de commande → Décisions du bureau → Habilitations). La personne désignée se connecte avec l’adresse indiquée et accepte ; cette désignation ne sert qu’une fois. Un espace ouvert auparavant par une présidence seule propose à ce compte unique de prendre la fonction de secrétaire financier.

### Qui peut modifier quoi

Les droits sont calculés par le serveur dans `lib/permissions.ts` ; les écrans reçoivent la liste et ne la déduisent pas de la fonction.

| Fonction | Lecture | Modification |
| --- | --- | --- |
| Secrétaire financier | Tout | Tout, sauf autoriser une sortie d’argent |
| Présidente | Tout | Rien ; autorise ou refuse les sorties d’argent |
| Directeur des projets | Tout | Money Market (prêts, remboursements, GOLD) ; autorise ou refuse les sorties d’argent |
| Trésorerie, secrétariat, censeur, contrôle des comptes | Selon la fonction | Rien, sauf accès temporaire |
| Membre | Son dossier | Ses propres demandes |

- **Sortie d’argent** (attribution, aide, retrait, dépense) : préparée par le secrétaire financier avec date et mode de versement, puis autorisée par la présidente **ou** le directeur, jamais par la personne qui l’a préparée ou qui la reçoit. Un prêt est accordé par le secrétaire financier ou le directeur, jamais par celui qui l’a préparé ou qui emprunte.
- **Accès temporaire** : le secrétaire financier confie un ou plusieurs domaines jusqu’à une heure précise (31 jours au plus), avec un motif. L’accès s’arrête seul, peut être retiré ou rendu, et tombe si l’un des deux comptes est bloqué. Il n’ouvre jamais des données que la fonction ne consulte pas. Les habilitations, la politique de crédit, la clôture d’un cycle et l’annulation d’une sanction ne se délèguent pas.
- **Comité directeur** : les pères fondateurs du groupe, et non des responsables nommés. Le secrétaire financier saisit la liste, la présidente la confirme. Un fondateur peut être simple membre ; il ne voit alors que son dossier, les noms et les demandes à signer. Si son adresse change, la présidente confirme de nouveau la liste.
- **Blocage d’urgence** : trois signatures de trois comptes, la présidente, le directeur et un membre du comité directeur. Si la présidente ou le directeur est visé, le secrétaire financier signe à sa place. La demande expire après 72 heures, gèle les fonctions et n’est pas montrée à la personne visée. Le rétablissement exige aussi trois signatures. Un fondateur ne peut pas être suspendu autrement.

### Intérim, élections et passation

- **Intérim confié** : le secrétaire financier confie toute sa fonction à la présidente, à un responsable ou à un fondateur, entre deux dates (92 jours au plus). Il peut y mettre fin. L’intérim tombe si son compte est bloqué.
- **Intérim par signatures** : s’il est indisponible, cinq personnes signent en 72 heures : la présidente, le directeur et trois autres fondateurs. La personne choisie ne signe pas et n’est ni la présidente ni le directeur. Le secrétaire financier absent garde la lecture mais ne modifie plus rien. L’intérim dure jusqu’à la passation avec son successeur élu ; la date prévue du vote est rappelée, sans arrêt automatique.
- L’intérimaire a tous les droits du secrétaire financier, sauf changer les fonctions, prêter un accès ou modifier la liste des fondateurs. Il n’autorise jamais une sortie d’argent qu’il a préparée.
- **Élections** (page « Élections et passation ») : on vote sur papier en assemblée, dans l’application, ou les deux à la fois. Une seule liste de votants sert aux deux : une personne qui a voté dans l’application ne peut plus être émargée, et l’inverse. La liste et les candidats sont figés à l’ouverture, pour 31 jours au plus.
- **Secret du vote** : l’application garde qui a voté, et séparément des bulletins sans nom ni heure. Personne ne les voit avant la saisie des bulletins papier, même par export. Chaque votant reçoit un code pour retrouver son bulletin après certification ; en dessous de cinq votes, les bulletins ne sont pas publiés aux membres. Limite : une personne ayant accès à la base de données de l’hébergement pourrait comparer des copies successives et relier un vote à un nom.
- **Dépouillement** : le secrétaire financier saisit les bulletins papier et le procès-verbal ; les voix de l’application s’ajoutent. La personne arrivée en tête est retenue ; une égalité impose un nouveau tour. Une fois le vote ouvert, seule une personne non candidate parmi la présidente, le directeur et les fondateurs peut le clore avant l’heure ou l’annuler. Le règlement enregistré dans l’application ne fixe ni quorum, ni majorité, ni durée de mandat : ils ne sont pas contrôlés.
- **Certification** : deux personnes parmi la présidente, le directeur et les fondateurs, non candidates et différentes de celle qui a saisi les résultats. Les membres ne voient les voix qu’ensuite.
- **Passation** : la fonction change quand le sortant et l’entrant ont signé. Si le sortant ne signe pas, deux personnes le constatent. Les soldes sont conservés à cette date. Les trois fonctions de gestionnaire, une fois occupées, ne changent que par cette voie.
- Hors application : transmettre aussi les accès bancaires, la boîte e-mail et l’hébergement.

1. **Dossier existant** : dans Centre de commande → Décisions du bureau → Sécurité des membres, le secrétaire financier (ou la personne à qui il a confié les dossiers) choisit le membre, vérifie le courriel en personne ou sur un canal indépendant déjà connu, et consigne une référence non sensible. Seul le secrétaire financier vérifie les autres responsables.
2. Remettre à la personne concernée son identifiant en privé. Elle ouvre /inscription et se connecte avec le code reçu à son adresse e-mail vérifiée. Un identifiant métier ne sert jamais de mot de passe.
3. **Nouvelle adhésion** : choisir Nouvelle adhésion pour réserver un numéro. Vérifier l’identité et rechercher les éventuels doublons avant d’accepter. Une admission ne crée aucune écriture financière et ne réécrit pas la liste du cycle en cours.
4. Revoir chaque demande dans Adhésions et inscriptions. Une décision périmée exige une nouvelle lecture. La liaison repose sur l’identité stable du compte, sans rattachement automatique par nom ou courriel.
5. **Incident** : le secrétaire financier peut suspendre l’accès d’un membre ou d’un responsable du comité, puis le rétablir. Pour l’un des trois gestionnaires, utiliser le blocage d’urgence. Les engagements et écritures sont conservés. Contrôler aussi le partage du site. Le bouton de confidentialité et le masquage après 10 minutes ne remplacent pas la déconnexion.
6. Les sauvegardes intégrales et les feuilles brutes sont réservées aux trois gestionnaires. Les responsables financiers habilités disposent du journal CSV. Tout export téléchargé doit être protégé séparément.

## Version 14

Le bloc **Décisions du bureau** centralise les changements de durée, les permutations de séances, les habilitations et la politique de crédit. Le calendrier et les paramètres renvoient aux contrôles correspondants. Les droits sont vérifiés côté serveur.

- Un échange conserve les demi-parts groupées. Pour les cycles tirés avec engagements connus, la simulation compare les soldes prévisionnels à chaque collecte. Un échange qui crée ou aggrave un déficit est refusé. La projection ne garantit pas les encaissements réels.
- Sur un cycle importé verrouillé, le secrétaire financier peut confirmer un rang signalé avec une référence de procès-verbal. Ni la date, ni le bénéficiaire, ni l’historique financier ne sont réécrits.
- Les pages ouvertes et visibles vérifient la version commune toutes les 20 secondes, au retour au premier plan et au rétablissement de la connexion. Les onglets envoient un signal sans données personnelles. Une saisie en attente peut différer la mise à jour : copier le brouillon avant de recharger. Un changement de rôle ou de compte réinitialise la vue. La démonstration reste isolée.

## Version 13

Le centre de commande est la page d’accueil du bureau. Il regroupe le calendrier, les tâches, le suivi des engagements et les contrôles de clôture. Les membres conservent leur portail individuel.

1. Préparer le cycle suivant, vérifier les participants, les parts et les groupes. Contrôler les 20 séances et les 3 AGE puis enregistrer la préparation.
2. Clôturer les séances et rapprocher les opérations du cycle précédent. Le secrétaire financier peut alors archiver ce cycle.
3. Le secrétaire financier ouvre la dernière préparation enregistrée et enregistre les règles votées. Toute correction du cycle provisoire impose une nouvelle validation.
4. Effectuer le tirage à partir de l’AGE d’ouverture. Les pages lisent le même registre et la même grille de montants. Les simulations et les prévisions ne créent pas de recettes.

## Version 12

- Le portail `/inscription` permet de demander le rattachement à un dossier existant ou une nouvelle adhésion. Le secrétaire financier vérifie et valide la demande. Le code membre seul ne donne aucun accès.
- L’espace personnel regroupe les rangs, le calendrier, les demandes de prêt, les paiements et les communications. Le formulaire de prêt distingue capital, retenue à la source et net reçu.
- La feuille de séance ordonne les membres par premier rang et affiche les passages multiples. Les permutations se terminent à la clôture de la troisième tontine ordinaire, au plus tard à la limite des deux premiers mois. Les AGE ne comptent pas.
- Les tests de rapprochement utilisent un classeur fictif. Les divergences de rang sont signalées sans modifier les écritures.

## Démarrage local

Utiliser Node.js 22.13 ou plus récent, pnpm 11.25.0 et une base MySQL 8 ou MariaDB 10.6+ vide.
Copier .env.example vers .env.local, renseigner la base et AUTH_SECRET, puis exécuter :

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Ouvrir http://localhost:3000. Les tables sont créées au premier accès. Sans boîte SMTP
configurée, et uniquement en développement, le code de connexion s’affiche dans le terminal.
Utiliser uniquement des données fictives dans cet environnement.

```sh
pnpm test
pnpm run typecheck
pnpm run build
```

Les tests du domaine utilisent le support TypeScript de Node, sans appels aux
prestataires de paiement. Les tests de base de données et de connexion s’exécutent si TEST_DB_NAME
(terminé par _test), TEST_DB_USER, TEST_DB_PASSWORD et TEST_DB_PORT désignent une base jetable ;
ses tables sont vidées. Sans ces variables, ils sont ignorés. Les tests d’import reconstruisent deux classeurs fictifs,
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
| lib/store.ts | Schéma MySQL et enregistrement transactionnel (journal, archives, état) |
| lib/auth.ts, app/connexion/ | Codes de connexion par e-mail et sessions |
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
Pour conserver celles-ci, prévoir séparément une sauvegarde protégée de la base MySQL
et des paramètres. L’export du journal (GET /api/export) n’est
pas un fichier source-manifest.json. Ne pas remplacer la base existante.

Le script Python scripts/analyze-sources.py correspond à l’analyse spécifique des deux
modèles historiques. Il lit des classeurs déjà convertis en JSON dans .private/
(history-workbook.json et live-workbook.json, plus aliases.json si nécessaire).
Il n’est pas requis pour exécuter l’application ni pour réutiliser l’export complet.

## Hébergement et services

L’application est un serveur Next.js standard avec une base MySQL/MariaDB, prévu pour
l’hébergement Node.js de Hostinger : `pnpm run build` puis `pnpm run start`.
Elle ne peut pas être publiée comme site statique.

**Connexion.** Un code à 8 chiffres, valable 10 minutes et 5 essais, est envoyé par e-mail.
La session dure 7 jours. Seules des empreintes des codes et des sessions sont conservées.
Limites : 8 codes par heure et par adresse, 200 au total. L’identité ne provient jamais
d’un en-tête de la requête. La sécurité d’un compte dépend donc de celle de sa boîte e-mail.

**Réglages obligatoires en production :** APP_ORIGIN (adresse publique exacte), AUTH_SECRET
(au moins 32 caractères aléatoires), la base (DB_*) et une boîte d’envoi (SMTP_*, EMAIL_FROM).

**Tâche planifiée.** Appeler POST /api/dispatch avec `Authorization: Bearer CRON_SECRET`
pour publier les messages programmés et envoyer les reçus en attente.

**Reprise depuis l’ancienne version.** Les identifiants de compte changent avec le mode de
connexion : aucune base D1 existante ne doit être copiée telle quelle. Prévoir une reprise
contrôlée des données et un nouveau rattachement de chaque membre.

Configurer les secrets dans l’environnement sécurisé de l’hébergeur (voir .env.example).
Les courriels, les paiements réels et les notifications des prestataires nécessitent
une configuration distincte, des autorisations et des tests des webhooks signés.
Les fichiers de licence des composants tiers sont conservés dans vendor/.

**THEBEST237    Together We thrive**
