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

Les écritures sont conservées en centimes signés. Une séance peut se clôturer avec un report négatif. Appliquer les schémas SQL 0001, 0002 puis 0003 après le schéma initial avant utilisation.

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
- La clôture répartit les intérêts effectivement perçus : 4/5 ajoutés au GOLD des membres au prorata de leur GOLD de la veille, 1/5 au fonctionnement. Les arrondis sont répartis au centime. Les dépôts du jour entrent dans la période suivante.
- Les nouveaux prêts exigent une prochaine AGE programmée. Les retraits d’épargne exigent deux cycles, un préavis de 14 jours et une double validation le jour du grand remboursement.

## Version 15 · Accès et confidentialité

**Première installation sur base vide :** garder le site privé. Après connexion, le propriétaire relève son propre identifiant de site affiché à l’initialisation et configure la variable serveur THEBEST_SETUP_USER_ID dans l’environnement protégé. Recharger, initialiser puis retirer la variable. Le premier visiteur ne peut pas s’attribuer la présidence. Une base déjà initialisée ne nécessite pas ce réglage.

1. **Dossier existant** : dans Centre de commande → Décisions de gestion → Sécurité des membres, la présidence ou le secrétaire financier choisit le membre, vérifie le courriel en personne ou sur un canal indépendant déjà connu, et consigne une référence non sensible. La présidence vérifie les autres responsables.
2. Partager le site en lecture avec la personne concernée et lui remettre son identifiant en privé. Elle ouvre /inscription avec son propre compte. Un identifiant métier ne sert jamais de mot de passe.
3. **Nouvelle adhésion** : choisir Nouvelle adhésion pour réserver un numéro. Vérifier l’identité et rechercher les éventuels doublons avant d’accepter. Une admission ne crée aucune écriture financière et ne réécrit pas la liste du cycle en cours.
4. Revoir chaque demande dans Adhésions et inscriptions. Une décision périmée exige une nouvelle lecture. La liaison repose sur l’identité stable du compte, sans rattachement automatique par nom ou courriel.
5. **Incident** : la présidence peut suspendre l’accès en ligne, puis le rétablir après vérification. Les engagements et écritures sont conservés. Contrôler aussi le partage du site. Le bouton de confidentialité et le masquage après 10 minutes ne remplacent pas la déconnexion.
6. Les sauvegardes intégrales et les feuilles brutes sont réservées à la présidence. Les responsables financiers habilités disposent du journal CSV. Tout export téléchargé doit être protégé séparément.

## Version 14

Le bloc **Décisions de gestion** centralise les changements de durée, les permutations de séances, les gestionnaires de l’application et la politique de crédit. Le calendrier et les paramètres renvoient aux contrôles correspondants. Les droits sont vérifiés côté serveur.

- Un échange conserve les demi-parts groupées. Pour les cycles tirés avec engagements connus, la simulation compare les soldes prévisionnels à chaque collecte. Un échange qui crée ou aggrave un déficit est refusé. La projection ne garantit pas les encaissements réels.
- Sur un cycle importé verrouillé, la présidence peut confirmer un rang signalé avec une référence de procès-verbal. Ni la date, ni le bénéficiaire, ni l’historique financier ne sont réécrits.
- Les pages ouvertes et visibles vérifient la version commune toutes les 20 secondes, au retour au premier plan et au rétablissement de la connexion. Les onglets envoient un signal sans données personnelles. Une saisie en attente peut différer la mise à jour : copier le brouillon avant de recharger. Un changement de rôle ou de compte réinitialise la vue. La démonstration reste isolée.

## Version 13

Le centre de commande est la page d’accueil du bureau. Il regroupe le calendrier, les tâches, le suivi des engagements et les contrôles de clôture. Les membres conservent leur portail individuel.

1. Préparer le cycle suivant, vérifier les catégories, les participants et leur nombre de noms. Contrôler les 20 séances et les 3 AGE puis enregistrer la préparation.
2. Clôturer les séances et rapprocher les opérations du cycle précédent. La présidence peut alors archiver ce cycle.
3. La présidence ouvre la dernière préparation enregistrée et approuve les règles. Toute correction du cycle provisoire impose une nouvelle validation.
4. Effectuer le tirage à partir de l’AGE d’ouverture. Les pages lisent le même registre et la même grille de montants. Les simulations et les prévisions ne créent pas de recettes.

## Version 12

- Le portail `/inscription` permet de demander le rattachement à un dossier existant ou une nouvelle adhésion. La présidence ou le secrétaire financier vérifie et valide la demande. Le code membre seul ne donne aucun accès.
- L’espace personnel regroupe les rangs, le calendrier, les demandes de prêt, les paiements et les communications. Le formulaire de prêt distingue capital, retenue à la source et net reçu.
- La feuille de séance ordonne les membres par premier rang et affiche les passages multiples. Les permutations se terminent à la troisième tontine ordinaire : dès sa clôture, ou le lendemain de sa date si elle n’est pas encore clôturée (article 29). Les AGE ne comptent pas.
- Les tests de rapprochement utilisent un classeur fictif. Les divergences de rang sont signalées sans modifier les écritures.

## Démarrage local

Utiliser Node.js 24, pnpm 11.25.0 et un terminal dans le dossier contenant package.json.
Pour une nouvelle installation, exécuter :

```sh
pnpm install --frozen-lockfile
pnpm run db:local
pnpm dev
```

La commande **db:local** applique les migrations 0000 à 0003 à une base D1 locale vierge ;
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
Le cycle comporte trois AGE. Un prêt porte 5 % d’intérêt fixe jusqu’à l’AGE suivante,
selon l’un des deux modes choisis à la demande. Pour 1 000 USD :

| Mode | Remis au membre | À rembourser |
| --- | --- | --- |
| Intérêts retenus au départ | 950 USD | 1 000 USD |
| Intérêts ajoutés à la fin | 1 000 USD | 1 050 USD |

Les intérêts perçus sont répartis à l’AGE : 80 % s’ajoutent au GOLD des membres, au
prorata de leurs avoirs GOLD de la veille, et 20 % vont à la gestion. L’intérêt ajouté
compte dans les avoirs de la période suivante. Les prêts utilisent le GOLD, puis
l’épargne des membres quand il est épuisé ou réservé à un projet. La règle de
répartition est la même dans les deux cas : l’épargne seule ne rapporte pas d’intérêt.

### Impayés et défauts (lib/defaults.ts)

- Un arriéré se règle après la clôture : il est crédité à la séance d’origine, la plus
  ancienne d’abord. Le rapport clôturé ne change pas.
- Un défaut exige deux personnes : le directeur des projets (gestionnaire des fonds)
  et un responsable financier du bureau.
- Pour un déficit de tontine, la caisse du bureau avance ce que son solde permet.
  Elle est remboursée en premier par tout paiement tardif ou toute saisie.
- Une saisie se fait sur le GOLD du membre, tout de suite, ou sur son prochain
  bénéfice de tontine. Dans ce cas, la cotisation du jour encore due est aussi retenue
  et l’application indique le montant net à remettre.
- Une saisie est proposée par une personne et s’exécute à la signature de l’autre
  (gestionnaire des fonds et responsable financier).
- Intérêts de retard (lib/late-interest.ts) : 5 % du principal restant par trimestre
  entamé après l’échéance, sur un prêt en défaut constaté. Un trimestre va d’une AGE à
  la suivante. La présidence active la règle avec la référence du vote en AGE ; les
  trimestres commencés avant l’activation ne sont pas comptés. Un paiement règle
  d’abord la dette d’origine, puis les intérêts de retard.

### Connexion par code e-mail (lib/login.ts, lib/session.ts, app/api/login)

- Dès que RESEND_API_KEY et EMAIL_FROM sont renseignés, la connexion se fait par un code
  à six chiffres envoyé par e-mail. Les en-têtes d’identité de l’hébergeur ne sont alors
  plus lus. Sans ces deux valeurs, la connexion ChatGPT d’origine reste active.
- L’adresse vérifiée par le bureau dans Sécurité des membres ouvre le dossier. Une
  adresse inconnue mène au formulaire d’inscription, soumis au bureau. Deux dossiers
  avec la même adresse n’ouvrent rien.
- Un code vaut 10 minutes, une seule fois, avec 5 essais. Une adresse reçoit au plus 5
  codes par heure et 15 par jour ; les adresses inconnues, 60 par jour au total. Codes et sessions sont stockés sous forme d’empreintes.
- Une session dure 30 jours après la dernière utilisation, ou 12 heures sur un appareil
  partagé. Suspendre puis rétablir un membre déconnecte tous ses appareils : c’est la
  marche à suivre pour un téléphone perdu.
- Seule la présidence remplace une adresse déjà vérifiée. L’ancienne adresse et les
  autres responsables sont prévenus. Personne ne peut changer celle de la présidence
  dans l’application.
- Mise en service : vérifier chez Resend un domaine appartenant à l’association,
  appliquer la migration 0003, renseigner les deux valeurs, puis ouvrir le site au
  public chez l’hébergeur. Un site privé exigerait encore un compte ChatGPT avant
  d’afficher la page de connexion. Les données restent protégées par la connexion.
- Première initialisation avec les codes : THEBEST_SETUP_USER_ID vaut mail: suivi de
  l’adresse de la présidence, en minuscules.
- RESEND_API_URL remplace l’adresse du service d’envoi pour les essais locaux.

### Gestionnaires de l’application (lib/roles.ts, lib/managers.ts)

- Les gestionnaires de l’application ne sont ni le bureau exécutif ni le comité
  directeur de l’association. Siéger dans ces instances ne donne aucun accès ici.
- Trois gestionnaires principaux : présidence, secrétaire financier et directeur des
  projets (fonds d’investissement). Ils décident et signent selon leur fonction.
- Un ou deux gestionnaires supplémentaires, facultatifs : ils voient les données,
  saisissent, corrigent et préparent les demandes. Ils n’approuvent ni sortie de fonds,
  ni prêt, ni saisie, ne clôturent pas de séance et ne changent pas les accès.
- Toute autre personne est un membre et ne voit que son propre dossier. Les anciennes
  fonctions (trésorerie, secrétariat, censeur, contrôle) ne donnent plus aucun droit.
- Un changement (remplacement, ajout ou retrait) indique la référence de la décision. Un
  gestionnaire principal propose, un autre confirme. Chaque personne dont l’accès change
  doit se reconnecter avec sa propre adresse.
- La présidence nomme seule uniquement quand aucun autre gestionnaire principal ne peut
  confirmer, par exemple la première fois. L’historique l’indique.
- Si un défaut concerne le directeur des projets, la présidence et le secrétaire
  financier signent ensemble.
- Ces droits valent dans l’application. L’accès au compte d’hébergement, qui contient la
  base, se transmet séparément.

### Catégories, participants et rapport du tirage (lib/enrollment.ts, lib/draw-report.ts)

- La préparation du cycle suit quatre étapes : calendrier, catégories, participants,
  vérification. Le bureau nomme de 1 à 9 catégories, dans l’ordre du tirage, puis classe
  chaque nom. Une personne peut avoir plusieurs noms dans des catégories différentes.
- Les neuf catégories de l’article 28 sont proposées. Chaque nom y est classé selon
  l’ancienneté, la présence et les échecs (deux au moins au cycle précédent). Le bureau
  peut changer un classement ; les écarts sont listés avant l’enregistrement. Un cas que
  l’article ne prévoit pas reste à décider. L’ancienneté des membres importés est à saisir.
- Les noms se saisissent ou se collent depuis Excel, une personne par ligne. Un membre
  existant est reconnu malgré la casse, les accents et l’ordre des mots. Un nouveau
  membre entre au registre avec l’enregistrement ; son e-mail peut être ajouté plus tard.
- Une préparation incomplète s’enregistre. Le cycle ne s’ouvre pas tant qu’un nom reste
  sans catégorie. Les catégories du cycle précédent sont reprises.
- Calendrier proposé : une séance tous les 14 jours, chaque AGE à la place d’une tontine
  (grand remboursement et collecte GOLD par membre, et non par nom).
- /tirage/rapport présente le résultat par catégorie, le calendrier des bénéficiaires, les
  sommes prévues et les signatures. Il s’imprime, s’enregistre en PDF et s’exporte en CSV.
  Après une permutation, le résultat du jour reste affiché et le calendrier suit l’ordre
  actuel. Aucune coordonnée personnelle n’y figure.
- Les membres voient ce rapport après un tirage en direct. Après un tirage en un clic, il
  reste réservé au bureau.

### Tirage en direct (/tirage, lib/live-draw.ts, app/api/draw)

- Chaque membre connecté ouvre /tirage sur son téléphone, dans la salle ou à distance.
  /tirage?ecran=1 est l’écran central : QR code, présence, puis rangs en grand.
- À l’ouverture, le serveur fige la liste (noms, catégories, dates) et publie l’empreinte
  SHA-256 de son secret. Chaque membre ajoute un mot ou un nombre, une seule fois.
  L’ordre se calcule à partir de la liste, du secret et de toutes les participations.
- L’ordre des catégories et la trésorerie par séance restent respectés. Un membre qui
  n’a pas participé garde son rang dans le tirage. Le bureau peut saisir la
  participation d’une personne sans téléphone ; la preuve indique qui l’a saisie.
- Après le tirage, chaque téléphone peut refaire le calcul et télécharger la preuve. Un
  tirage annulé reste mentionné, avec son motif, dans la preuve du suivant.
- La répétition suit le même déroulement sans modifier le cycle.
- Limite : une personne ayant accès à la base de données peut lire le secret avant la
  fin. Garder cet accès hors du bureau qui conduit le tirage.
- Le tirage en un clic du centre de commande reste disponible en secours. Il ne produit
  pas de preuve vérifiable.
- La migration 0002 crée les tables draws et draw_contributions.

### Dossiers de gestion (lib/dossiers.ts, app/api/dossiers)

- Échanges entre le directeur des projets et le bureau, avec pièces jointes (PDF, JPG,
  PNG, DOCX, XLSX ; 3 par message, 5 Mo chacune) conservées dans R2.
- Les messages ne se modifient pas et ne se suppriment pas. Une décision est adoptée
  par deux personnes : le directeur des projets et un responsable financier.
- La personne concernée ne lit pas son dossier. Le contrôle des comptes lit sans
  écrire.

### Journal et sauvegardes (lib/journal.ts, app/api/journal)

- Le journal se consulte par cycle, séance, membre, nature et compte, puis s’exporte en
  CSV. Chaque membre y voit uniquement ses écritures.
- La page compare la table ledger_entries au registre, cycle par cycle.
- Chaque clôture de séance dépose une copie complète dans R2 (préfixe backups/). Ces
  copies restent chez le même hébergeur : la présidence doit en télécharger une
  régulièrement et la garder ailleurs. Les pièces jointes n’y sont pas incluses.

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
connexion par code e-mail (ou, à défaut, l’authentification de Sites). Le manifeste .openai/hosting.json ne contient
aucun identifiant du site de production. Attribuer à une nouvelle instance son propre
identifiant et ses propres ressources. GitHub Pages ne peut pas exécuter ces routes serveur.

Sur un autre hébergeur, configurer la connexion par code e-mail avant toute ouverture.
Les en-têtes d’identité de Sites ne doivent provenir que d’une passerelle de confiance
qui supprime les valeurs reçues du client. Réserver la première connexion à la présidence.
Le serveur local et son authentification simulée ne doivent pas être exposés sur Internet.

Configurer les secrets dans l’environnement sécurisé de l’hébergeur (voir .env.example).
Les courriels, les paiements réels et les notifications des prestataires nécessitent
une configuration distincte, des autorisations et des tests des webhooks signés.
Les fichiers de licence des composants tiers sont conservés dans build/ et vendor/.

**THEBEST237    Together We thrive**
