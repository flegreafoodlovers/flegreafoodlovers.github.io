# Apps Script — Upload foto su Drive

Usa questo script **solo se** quello attuale (campo Endpoint in admin > Importa da Facebook) non supporta già `uploadImage`.

Deploy in 5 passi: incolla `Code.gs` su script.google.com, imposta la proprietà `DRIVE_FOLDER_ID` (ID cartella Drive, facoltativo) e `FIREBASE_API_KEY` (consigliata, stessa di `js/firebase-config.js`), distribuisci come App web — Esegui come Me, accesso Chiunque — e incolla l'URL `/exec` nel campo Endpoint in admin.

Le foto arrivano compresse a max 1600px JPEG dal sito, vengono messe nella cartella scelta, condivise come "Chiunque abbia il link" e il link torna al sito, che lo salva in Firestore nell'album.
