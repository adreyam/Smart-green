Guide d'installation — Smart Green ENSIT

Prérequis:
XAMPP installé sur votre machine (version recommandée : 8.x)
Navigateur web moderne (Chrome, Firefox, Edge)

Étape 1 — Extraction du projet
Extrayez le dossier du projet et placez-le dans le répertoire racine de XAMPP :
C:\xampp\htdocs\smart-green-ensit\

Étape 2 — Démarrage des serveurs
Ouvrez le XAMPP Control Panel
Cliquez sur Start en face de Apache
Cliquez sur Start en face de MySQL
Les deux lignes doivent passer au vert ✅

Étape 3 — Création et importation de la base de données
Ouvrez votre navigateur et accédez à :
http://localhost/phpmyadmin/
Dans le panneau gauche, cliquez sur Nouvelle base de données (ou New)
Dans le champ Nom de la base de données, saisissez exactement :
smart_green_ensit
puis cliquez sur Créer
Une fois la base créée, cliquez sur l'onglet Importer (en haut)
Cliquez sur Choisir un fichier et sélectionnez le fichier :
C:\xampp\htdocs\smart-green-ensit\smart_green_ensit.sql
Laissez les paramètres par défaut et cliquez sur Importer (ou Exécuter)
Un message de confirmation ✅ indique que l'importation s'est effectuée avec succès.

Étape 4 — Lancement de l'application
Ouvrez votre navigateur et accédez à l'URL suivante pour créer votre compte :
http://localhost/smart-green-ensit/register.html

Email : admin@ensit.tn
Mot de passe : Admin@2026