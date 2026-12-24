[Dépôt miroir sur CNB](https://cnb.cool/hecoococ/open-deepseek-harness-desktop)

<p align="center"><img src="../../apps/desktop/src/icon.png" width="112" alt="Icône Open DeepSeek Harness Desktop"></p>

# Open DeepSeek Harness Desktop

<p align="center"><strong>🎉 Félicitations ! L’interface de ce projet est désormais disponible en français.</strong></p>

<p align="center"><strong>L’édition de bureau communautaire de DeepSeek Harness, prête à l’emploi et renforcée pour la sécurité des dépendances</strong></p>

Langues : [简体中文](../../README.md) · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · Français · [Deutsch](README.de.md) · [Português](README.pt-BR.md)

> [!IMPORTANT]
>
> **[v0.4.0-alpha.1 est disponible](https://github.com/flaqai/open-deepseek-harness-desktop/releases/tag/odsh-v0.4.0-alpha.1)** · [CNB](https://cnb.cool/hecoococ/open-deepseek-harness-desktop/-/releases/tag/odsh-v0.4.0-alpha.1) · [SHA256SUMS](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/SHA256SUMS)
>
> [DeepSeek Harness `dsh-v0.4.0-alpha.1`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-alpha.1) · Compatible avec DeepSeek 4.1-1017 (DeepSeek-V4.1-Flash, mise à jour 1017).

Open DeepSeek Harness Desktop est une distribution indépendante et maintenue par la communauté de [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). Les installateurs incluent Node.js, pnpm et le runtime Harness : configuration des modèles, sessions de code, traces d’exécution, plugins, Skills, outils de code externes et bots IM fonctionnent sans préparer un environnement de développement.

> [!NOTE]
>
> Ce dépôt n’est pas un produit officiel de DeepSeek. Il reste en préversion ; formats de données, politiques de compatibilité et installation peuvent encore évoluer.

## Nouveautés de 0.4.0-alpha.1

- Intègre la version amont 0.4.0-alpha.1 et les espaces de travail à plusieurs dossiers. Les données essentielles sont sauvegardées avant la première migration. Les conversations et les pièces jointes peuvent aussi être incluses.
- Le diagnostic peut exporter des données expurgées ou ouvrir l’assistant de réparation en mode sans échec. Les statistiques d’utilisation sont désactivées par défaut sur ordinateur et sur le Web.
- Windows ARM64 dispose d’un programme d’installation natif et d’un ZIP portable. Les mises à jour intégrées conservent l’architecture actuelle.

## Principales fonctions actuelles

- **Réglages communautaires personnalisables** : réorganisez par appui long, déplacez entre les groupes et repliez vos propres groupes ; redimensionnez séparément la fenêtre centrée et sa barre latérale, ou rétablissez leurs dimensions par défaut.
- **Orthographe locale et actions contextuelles** : les champs modifiables proposent annuler, rétablir, couper, copier, coller, tout sélectionner et des corrections. Le texte sélectionné peut être copié, ajouté comme citation officielle ou repris dans une nouvelle conversation ou une conversation latérale, sans envoi automatique.
- **Aperçu des images sous les réponses** : les chemins locaux d’images résolus dans une réponse apparaissent en miniatures sous celle-ci, avec aperçu et accès au gestionnaire de fichiers, sans rechercher dans la trace d’exécution.
- Playwright MCP et Chrome DevTools MCP sont inclus et utilisent Chrome ou Chromium en local. Computer Use intégré requiert les autorisations du système.
- **9 langues d’interface intégrées** : chinois simplifié, anglais, japonais, coréen, allemand, français, espagnol, portugais (Brésil) et russe. La langue se change dans les réglages, sans plugin linguistique supplémentaire.
- Espace de conversation avec largeur réglable, navigation par tours, consommation exacte de Token et file d’envoi.
- Import dans un environnement indépendant, partage direct d’un dossier ou nouveau départ.
- Découverte de plugins fondée sur le vrai catalogue, les catégories, l’état local et l’installation directe.
- Diagnostic avant démarrage, exercices, quarantaine et récupération pour pnpm, Cordis et Loader.
- Navigation des Réglages défilable, réordonnable et persistante.
- Distributions natives et intégration de bureau pour Windows, macOS et Linux.

## Espace de conversation IA

Les réponses terminées peuvent replier le processus et le System Prompt. La largeur et la taille du texte sont réglables ; les tableaux Markdown suivent la taille du corps, tandis que la navigation compacte par tours, la consommation exacte de Token et la coloration continue du code facilitent l’examen des longues conversations.

L’historique utilise des cartes qui distinguent les réponses terminées, annulées et interrompues. Un brouillon non envoyé reste présent après un changement de session et le prochain message peut rejoindre la file pendant une exécution. Les images s’affichent immédiatement pendant la compression et l’envoi en arrière-plan ; les images de la trace, les fichiers locaux envoyés et les références de fichier ou de session restent également utilisables après modification du texte adjacent.

## Premier démarrage et environnements indépendants

Au premier lancement, le client vérifie le dossier DSH officiel par défaut ~/.dsh. S’il est absent ou non pris en charge, vous pouvez choisir un autre dossier compatible ou créer un environnement vide appartenant à Desktop.

### Importer dans un environnement indépendant

Les réglages, identifiants, sessions, espaces de travail, presets Agent, Skills et connexions sont copiés sans modifier la source. Profiles, node_modules, lockfiles, runtimes de plugins, états de quarantaine et identifiants anonymes ne le sont pas. Les plugins sont réinstallés dans le Profile Desktop ; les changements ultérieurs restent séparés du CLI/Web officiel. Lors de la création d’une copie indépendante depuis la version officielle ou communautaire, les pièces jointes des sessions de `attachments/v1` sont également copiées. Les pièces jointes manquantes ne sont pas ajoutées automatiquement aux dossiers existants.

### Réutiliser une configuration du bureau communautaire

Le dossier officiel ~/.dsh peut uniquement être importé dans un environnement indépendant. Les dossiers portant l’identité de ce produit ou un enregistrement valide d’une ancienne version Desktop peuvent être réutilisés directement. Lorsqu’un ancien dossier contient des données DSH reconnaissables sans aucun de ces enregistrements, l’application demande de confirmer qu’il provient d’une ancienne version d’Open DeepSeek Harness Desktop. Les identités endommagées ou explicitement étrangères restent refusées afin d’éviter de charger silencieusement des Profiles ou plugins incompatibles.

### Repartir de zéro

Créez un environnement vide et indépendant sans lire ni importer les réglages, sessions ou plugins existants.

### Choisir un répertoire de données indépendant

**Importer dans un environnement indépendant** et **Repartir de zéro** permettent de choisir avant de continuer entre l’emplacement géré par défaut et un dossier vide personnalisé. Ce dossier devient la racine indépendante du client ; la source n’est ni modifiée ni synchronisée. Sous Windows, les sessions, Profiles de plugins et autres données croissantes peuvent être placés sur D: ou un autre volume non système afin de soulager C:.

Dans **Réglages → Réglages généraux**, rouvrez le sélecteur de dossiers pour réutiliser un dossier vérifié de la version de bureau communautaire, importer des données ou repartir de zéro. Le dossier officiel `~/.dsh` sert uniquement de source d’importation dans ce sélecteur. Le choix prend effet au redémarrage. Le bouton de changement est masqué si l’environnement de lancement définit `DSH_HOME`.

L’assistant peut ensuite configurer la clé API du modèle, connecter l’accès mobile, préparer les bots IM WeChat, Feishu et autres, puis connecter Codex si nécessaire. Chaque étape peut être ignorée et terminée plus tard dans les Réglages.

## Découverte, installation et mise à jour des plugins

« Explorer les plugins » consulte le vrai catalogue du Plugin Marketplace au lieu d’une liste fixe. Les vues populaires et par catégorie affichent les Stars, les téléchargements des 30 derniers jours et l’état local. Un plugin peut suivre directement le flux d’installation contrôlé ou être ouvert dans le marché complet pour consultation et gestion.

Le catalogue réussi est mis en cache pendant 24 heures, et changer de catégorie ne le télécharge pas de nouveau ; une actualisation forcée reste disponible. L’état installé est relu séparément à chaque ouverture. Une panne réseau affiche sa cause réelle et, si un ancien cache existe, permet de continuer avec un avertissement. Les plugins locaux conservent une identité de paquet ou de dépôt vérifiable, ce qui permet au marché d’identifier la source en ligne et de proposer **Restaurer** ; la source locale elle-même n’est pas mise à jour et doit être restaurée en version en ligne pour participer aux vérifications normales.

## Sélection et restauration des plugins importés

L’import indépendant copie la configuration et une liste de restauration, jamais l’ancien node_modules. Chaque entrée reçoit un état : **fourni par le client**, **vérification en cours**, **disponible en ligne**, **source en ligne indisponible** ou **vérification temporairement impossible** en cas de réseau, délai, authentification ou limitation.

Si la source en ligne manque, l’utilisateur peut choisir un dossier source ou un .tgz. Le client valide le nom du paquet, les chemins de l’archive, le manifest et la taille ; un dossier source est remballé avec les scripts de cycle de vie désactivés. Toute restauration passe par les autorisations de build, le diagnostic des dépendances partagées et la quarantaine si nécessaire. L’ancien node_modules et les adresses inconnues ou contenant des identifiants ne sont jamais exécutés directement.

<p align="center"><img src="../../assets/readme/imported-plugin-restore-zh.png" width="900" alt="Vérification de source et restauration locale des plugins importés"><br><sub>État des sources, restauration en ligne et restauration locale protégée</sub></p>

## Diagnostics super-renforcés

Les plugins tiers partagent le processus Node.js et le graphe de services Cordis du Host. Une dépendance transitive, le mode de liaison pnpm ou une ancienne entrée Loader peut provoquer des appels d’outil vides, des erreurs .prepare ou une liste de plugins absente avant même l’ouverture des Réglages.

Le diagnostic s’exécute donc dans la composition du Profile et la couche de démarrage, pas dans un plugin ordinaire. Avant tout code tiers, il lit le manifest, pnpm-lock.yaml, les réglages Workspace, l’ordre des Bundles, le graphe réellement installé et le runtime partagé de l’installation courante.

### De la quarantaine au démarrage à une réparation exploitable

La protection couvre le démarrage et l’interface principale : la couche de boot identifie et retire d’abord le plugin incompatible, le client annonce clairement ce qui a été isolé, puis Diagnostics affiche la cause, la version d’origine et des actions concrètes de mise à jour ou de désinstallation.

<p align="center"><img src="../../assets/readme/diagnostics-startup-quarantine-zh.png" width="900" alt="Mise en quarantaine de dsh-font au démarrage"><br><sub>Détecter et isoler un plugin incompatible pendant le démarrage</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-quarantine-notice-zh.png" width="900" alt="Notification des plugins isolés après le démarrage"><br><sub>Entrer dans l’interface en sécurité puis indiquer précisément les éléments isolés</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-repair-guidance-zh.png" width="900" alt="Cause et actions de réparation dans Diagnostics"><br><sub>Afficher la cause, la version, la source d’origine et les choix de récupération</sub></p>

Les Context, Service et Symbol de Cordis dépendent de l’identité physique du module, pas seulement de la version. Deux copies de @deepseek-ai/cordis ou dsh-tools de même version mais de real paths différents restent deux instances JavaScript. L’inspection parcourt chaque plugin racine, les dépendances directes et transitives, les plages déclarées et les chemins résolus ; les peerDependencies valides ne sont pas signalées.

Elle contrôle les singletons Host, la cohérence Profile/lockfile, les Bundles orphelins ou dupliqués, les plugins fantômes, le Store pnpm, les installations incomplètes, allowBuilds, les permissions prepare et la déduplication peer.

L’ordre est **inspection en lecture seule → convergence sans perte → installation du strict nécessaire → nouvelle vérification des real paths → quarantaine si nécessaire**. Un Profile sain ne lance pas pnpm. Les overrides link: gérés ne sont utilisés que pour une plage compatible et ne réduisent jamais minimumReleaseAge ni un allowBuilds: false explicite. Un succès pnpm ne suffit pas : le démarrage reprend seulement après cohérence des chemins physiques et du Loader.

Si la convergence ne peut pas être prouvée sûre, seul le plugin racine responsable est retiré des dépendances actives et de l’ordre des Bundles. Spécification, version, chaîne, motif et date sont conservés. La quarantaine n’est terminée que lorsque le paquet a physiquement quitté le Profile, que les Host partagés pointent vers les copies canoniques et que la nouvelle inspection réussit. Le but est d’expliquer qui a échoué, pourquoi, quelle protection a été appliquée et quoi faire ensuite.

Diagnostics affiche le plugin responsable, sa version, le motif de quarantaine et un résumé de la chaîne de dépendances. L’utilisateur peut relier et retenter la récupération, approuver l’élément de build précisément identifié, rechercher une mise à jour compatible dans le marché ou désinstaller complètement. Le plugin ne rejoint le runtime qu’après une nouvelle inspection réussie.

### Centre d’exercices de diagnostic

Les versions de développement et installée fournissent des échantillons hors ligne pour reproduire des copies Host parallèles, Bundles orphelins, modules absents, Patch invalides, Loader dupliqués, échecs de cycle de vie, autorisations de build bloquées et réparations interrompues. Les scénarios choisis s’exécutent dans l’ordre et affichent le scénario et la phase en cours, les scénarios restants, le résultat et la durée. La cible isolée ne modifie pas le Profile utilisateur ; le mode avancé sur le vrai Profile restaure et réinspecte à la fin. Si la récupération propre ne peut pas être démontrée, les plugins ne redémarrent pas ; des résumés JSON et texte anonymisés sont conservés et le rapport JSON peut être exporté.

<p align="center"><img src="../../assets/readme/diagnostics-lab-sandbox-zh.png" width="900" alt="Scénarios isolés du centre d’exercices"><br><sub>Cible isolée : exercer plusieurs pannes sans modifier le Profile utilisateur</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-lab-live-profile-zh.png" width="900" alt="Mode avancé sur le Profile actif"><br><sub>Profile actif avancé : vérifier la quarantaine, la récupération et la réinspection</sub></p>

> [!CAUTION]
>
> Dans cette version, la réussite de l’exercice sur le vrai Profile n’est pas garantie. Sauvegardez la configuration ou utilisez un répertoire de données isolé avant de le lancer, car le risque de plantage est élevé. N’utilisez pas ce mode en production. Si un test réel est indispensable, n’activez qu’un seul scénario à la fois.

## Sélection de texte et menu contextuel

Sélectionner du texte en lecture seule dans une conversation, une sortie d’outil, un détail ou un aperçu de fichier affiche une barre horizontale. Un clic droit sur la sélection ouvre un menu vertical arrondi.

- **Copier** vers le presse-papiers.
- **Demander dans une nouvelle conversation** : crée une conversation avec la sélection dans la zone de citation officielle, sans envoi automatique.
- **Ajouter à la conversation** : ajoute la sélection à la zone de citation de la conversation actuelle en conservant le brouillon.
- **Demander dans une conversation latérale** : ouvre une conversation distincte dans la barre latérale droite avec la citation, sans remplacer la conversation principale.

Les champs modifiables ont leur propre menu : annuler, rétablir, couper, copier, coller, tout sélectionner, activation de l’orthographe locale et suggestions disponibles. Windows/Linux incluent les dictionnaires ; macOS utilise la correction système. Le texte n’est envoyé ni à une IA ni à un service de correction externe. Les réponses en lecture seule ne proposent pas de correction modifiant le texte d’origine.

<p align="center">
  <strong>Barre de sélection</strong><br>
  <img src="../../assets/readme/selection-toolbar-zh.png" width="900" alt="Barre horizontale après sélection">
</p>

<p align="center">
  <strong>Menu contextuel</strong><br>
  <img src="../../assets/readme/selection-context-menu-zh.png" width="900" alt="Menu vertical après clic droit">
</p>

## Fonctions expérimentales

**Réglages → Outils et capacités** propose Browser Use, Computer Use et Auto review. Les connecteurs et dépendances de Playwright MCP, Chrome DevTools MCP sont inclus pour une configuration hors ligne ; les autres moteurs, dont Stagehand et Cua Driver MCP, s’installent à la demande. Si un navigateur local est disponible et qu’aucun choix n’existe, la première configuration sélectionne Playwright. Les choix existants et les désactivations explicites sont conservés ; les services ne démarrent que pour les sessions concernées. L’absence de Chrome/Chromium local produit une invitation à l’installer. Ces capacités restent expérimentales. Computer Use intégré est activé par défaut sous macOS et Windows. Il peut être désactivé dans les paramètres des plugins intégrés. Les pilotes existants restent utilisés s’ils sont activés et disponibles.

## Expérience de bureau

- Exécution en zone de notification, sortie complète et redémarrage rapide depuis macOS ou Windows/Linux.
- Notifications d’échec et de reprise, accès au journal Harness fixe, aide après 15 secondes d’attente.
- Recherche de Release, progression du téléchargement, validation SHA256SUMS et ouverture de l’installateur dans les Réglages généraux.
- Ajout et suppression sûrs de la commande dsh intégrée dans le PATH système.
- Barre de titre personnalisée Windows/Linux, comportement natif macOS, écriture presse-papiers limitée.
- Codex et Claude Code sont installés à la demande depuis **Réglages → Outils externes**, et non intégrés aux installateurs.

### Plugins prédéfinis

L’installateur contient dix presets inclus sous forme d’archives locales dont l’intégrité est vérifiée : Plugin Marketplace, dsh-im, `dsh-pocket`, `@agents-anywhere/dsh-bridge-next`, `@ychris12138/dsh-usage-stats`, `dsh-mermaid`, `dsh-whale-widget`, `@weibaohui/skills-management`, `@dsh-plugins/mcp-panel` et `dsh-context`. Agents Anywhere reste désactivé jusqu’à son activation explicite par l’utilisateur. Smooth Stream ne fait pas partie des presets de démarrage. `dsh-font` est fourni uniquement comme échantillon pour les exercices de diagnostic. Lorsqu’un utilisateur désinstalle un preset, le client ne le réinstalle pas automatiquement.

#### Remerciements aux plugins prédéfinis

Merci aux auteurs et mainteneurs des dix presets inclus actuels : [`dshmarket`](https://github.com/dsh-market/dsh-market), [`@xmanrui/dsh-im`](https://github.com/xmanrui/dsh-im), [`dsh-pocket`](https://github.com/shaobeichen/dsh-pocket), [`@agents-anywhere/dsh-bridge-next`](https://github.com/anywhere-labs/Agents-Anywhere/tree/main/dsh-bridge-next), [`@ychris12138/dsh-usage-stats`](https://github.com/Ychris12138/dsh-usage-stats), [`dsh-mermaid`](https://github.com/MrmoLabs/dsh-mermaid), [`dsh-whale-widget`](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget), [`@weibaohui/skills-management`](https://github.com/weibaohui/skills-management), [`@dsh-plugins/mcp-panel`](https://github.com/seanchen88/dsh-pluginHive/tree/0998f5ac4e730d6c709e0638441892dab172c57e/packages/mcp-panel), [`dsh-context`](https://github.com/bowenliang123/dsh-context). Le panneau MCP provient du sous-paquet MCP de dsh-pluginHive ; Bridge renvoie au sous-répertoire correspondant d’Agents Anywhere. Ce projet assure l’intégration au bureau et la distribution avec vérification d’intégrité ; code, ressources, licences et maintenance restent aux projets d’origine. Merci également aux mainteneurs de Playwright MCP, Chrome DevTools MCP et Cua Driver pour les dépendances incluses.

Les installations et configurations Pocket existantes sont conservées lors de la mise à niveau ; Pocket peut être désinstallé manuellement depuis la gestion des plugins.

<p align="center"><img src="../../assets/readme/preset-im-robot-zh.png" width="900" alt="Connecter WeChat et d’autres bots IM avec dsh-im"><br><sub>Bots IM : WeChat, Feishu, DingTalk, WeCom, QQ, Slack, Telegram, Discord et WhatsApp</sub></p>

Lors d’une mise à niveau sur place, le client compare l’enregistrement, la dépendance, le Bundle et la version réelle du paquet. Seules les anciennes versions gérées par Desktop sont mises à niveau de manière transactionnelle ; les versions utilisateur plus récentes, sources personnalisées, suppressions explicites et versions figées par instantané sont conservées. **Restaurer** sert uniquement à basculer explicitement vers la source registry en ligne.

<p align="center"><img src="../../assets/readme/preset-plugin-restore-online-zh.png" width="900" alt="Restaurer les presets locaux comme versions en ligne"><br><sub>Utilisez Restaurer pour basculer vers la source registry en ligne</sub></p>

### Navigation des Réglages personnalisable

Maintenez une entrée des Réglages pendant 200ms pour la réordonner, la déplacer entre les groupes ou la placer seule. Les groupes personnalisés se replient, les noms longs passent à la ligne et les indicateurs d’insertion distinguent les destinations. Les lignes libèrent la place pendant le déplacement et l’agencement final est enregistré. Faites glisser les bords de la fenêtre pour la redimensionner dans les limites prévues tout en la gardant centrée ; une séparation indépendante à côté de la barre de défilement règle la largeur latérale. Le menu des Réglages restaure les dimensions par défaut. La barre ne s’épaissit qu’au survol de sa colonne et ne sert pas de poignée de redimensionnement. L’en-tête ouvre journaux et configuration. Sous Windows/Linux, titre et contenu Harness utilisent des vues natives séparées.

<p align="center"><img src="../../assets/readme/settings-navigation-reorder-zh.png" width="900" alt="Illustration du tri dans une ancienne interface des Réglages"><br><sub>Ancienne illustration ; l’interface actuelle prend en charge appui long, groupes et redimensionnement</sub></p>

## Thèmes et arrière-plans

Modes système, clair, sombre, huit thèmes produit, huit illustrations intégrées et arrière-plans PNG/JPEG/WebP locaux. Les images personnalisées restent dans le stockage local du navigateur et ne sont pas envoyées au modèle.

<table><tr><th width="50%">Thèmes</th><th width="50%">Arrière-plans</th></tr><tr><td align="center"><img src="../../assets/readme/theme-settings-en.png" alt="Réglages des thèmes"></td><td align="center"><img src="../../assets/readme/background-settings-en.png" alt="Réglages des arrière-plans"></td></tr></table>

## Télécharger et installer

Téléchargez le paquet adapté depuis [GitHub Releases](https://github.com/flaqai/open-deepseek-harness-desktop/releases/tag/odsh-v0.4.0-alpha.1).

| Système | Architecture | Paquet |
| --- | --- | --- |
| macOS | Apple Silicon arm64 | DeepSeek-Harness-macos-arm64.dmg |
| macOS | Intel x64 | DeepSeek-Harness-macos-x64.dmg |
| Windows | x64 | [`DeepSeek-Harness-windows-x64.exe`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-x64.exe) / [`.zip`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-x64.zip) |
| Windows | arm64 | [`DeepSeek-Harness-windows-arm64.exe`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-arm64.exe) / [`.zip`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-arm64.zip) |
| Linux | Debian / Ubuntu x64 | DeepSeek-Harness-linux-x64.deb |
| Linux | Fedora / RHEL x64 | DeepSeek-Harness-linux-x64.rpm |

Vérifiez les fichiers avec SHA256SUMS. Les builds macOS sont signés ad-hoc et non notariés ; si Gatekeeper bloque l’application, utilisez **Réglages Système → Confidentialité et sécurité → Ouvrir quand même**. Windows peut afficher un avertissement de réputation pour une build récente ou non signée.

Si la Release choisie propose `DeepSeek-Harness-windows-x64.zip` ou `DeepSeek-Harness-windows-arm64.zip`, extrayez toute l’archive dans un dossier distinct et lancez `Open DeepSeek Harness Desktop.exe`. Cette version ne nécessite pas d’installation, ne crée pas d’entrées de registre d’installation et n’enregistre pas automatiquement PATH. La configuration et l’historique restent dans le dossier habituel de données utilisateur et ne suivent pas le dossier ZIP. N’extrayez pas le ZIP sur une installation existante. La version publiée `0.2.2-rc.5` fournit également le ZIP Windows.

La suppression manuelle de l’ancien dossier du programme peut laisser des entrées qui bloquent la réinstallation. L’outil général de réparation se trouve dans [`tools/windows-install-repair/`](../../tools/windows-install-repair/README.md) ; les builds Windows qui l’incluent le fournissent aussi dans `resources/support/windows-install-repair/` à l’intérieur du dossier du programme. Il vérifie les entrées de cette application puis, après votre confirmation, les sauvegarde avant réparation ; il ne supprime ni configuration, ni historique, ni fichiers du programme.

## Exécuter depuis les sources

Installez Node.js ^22.19.0 ou 24+ et pnpm 11.7.0 :

    git clone https://github.com/flaqai/open-deepseek-harness-desktop.git
    cd open-deepseek-harness-desktop
    pnpm install
    pnpm run build
    pnpm run dev:desktop

Pour lancer uniquement la version web depuis les sources, utilisez `pnpm dsh web`. Elle utilise `DSH_HOME`, généralement `~/.dsh` si cette variable est absente. L’application de bureau installée utilise le dossier actuellement sélectionné. Les données importées ne sont pas synchronisées avec la source.

## Sécurité, communauté et licence

Le renderer désactive l’intégration Node et active context isolation et le sandbox Chromium. La navigation est limitée à l’origine loopback exacte de Harness ; aucun bridge générique n’expose commandes, fichiers ou URL arbitraires. Stockez les clés API avec le service d’identifiants Harness.

- [Guide utilisateur](../../docs/user/guide/index.md), [guide des plugins](../../docs/user/develop/framework/index.md), [guide des Skills](../../docs/subsystems/skills.md)
- Bugs et idées : [GitHub Issues](https://github.com/flaqai/open-deepseek-harness-desktop/issues)
- Projet amont : [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)

Open DeepSeek Harness Desktop est publié sous [licence MIT](../../LICENSE). Les licences tierces figurent dans [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md).

## Remerciements

Les dix presets inclus actuels et leurs liens figurent dans « Remerciements aux plugins prédéfinis ». DSH Smooth Stream n’est plus un preset de démarrage actuel ; nous remercions également son auteur pour sa contribution antérieure. Merci aussi aux [mainteneurs de DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) et aux projets [OpenAI Codex](https://github.com/openai/codex) et [Claude Code](https://github.com/anthropics/claude-code).

## Friends

- [DSHFind](https://dshfind.com/zh) — communauté chinoise d’apprentissage et de partage autour de DeepSeek Harness.
