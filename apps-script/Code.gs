/**
 * FFL — Google Apps Script: upload foto su Google Drive
 * SOLO SE lo script attuale NON supporta già l'azione "uploadImage".
 * Se il pulsante copertina / galleria funziona già con lo script
 * esistente (scheda "Importa da Facebook (AI)" in admin.html),
 * NON sostituirlo: l'AI dipende da quello script.
 *
 * Deploy:
 * 1. script.google.com > Nuovo progetto, incolla questo file.
 * 2. Imposta la proprietà di script DRIVE_FOLDER_ID con l'ID della
 *    cartella Drive dove vuoi le foto (apri la cartella su Drive,
 *    l'ID è la parte dopo /folders/ nell'URL). Se vuota, usa la root.
 * 3. Facoltativo ma consigliato: FIREBASE_API_KEY (la stessa apiKey
 *    di js/firebase-config.js). Se impostata, lo script verifica
 *    l'idToken Firebase prima di caricare. Se non impostata,
 *    chiunque abbia l'URL /exec potrebbe caricare: tienilo privato.
 * 4. Esegui > Distribuisci > Nuova distribuzione > App web
 *    Esegui come: Me — Chi ha accesso: Chiunque.
 * 5. Copia l'URL /exec e incollalo in admin.html, scheda
 *    "Importa da Facebook (AI)", campo URL Endpoint.
 *
 * Il sito invia: { action:"uploadImage", idToken, imageBase64,
 * imageMimeType, fileName } e si aspetta { ok:true, url, id, name }.
 */
const FOLDER_ID_KEY = 'DRIVE_FOLDER_ID';
const FIREBASE_API_KEY_KEY = 'FIREBASE_API_KEY';

function doGet() {
  return json_({ ok: true, service: 'ffl-drive-upload' });
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents || '{}');
    if (data.action !== 'uploadImage') {
      return json_({ ok: false, error: 'Azione non supportata: ' + (data.action || '') });
    }
    if (!data.imageBase64 || !data.fileName) {
      return json_({ ok: false, error: 'Manca immagine o nome file.' });
    }

    const apiKey = PropertiesService.getScriptProperties().getProperty(FIREBASE_API_KEY_KEY);
    if (apiKey && data.idToken) {
      const check = UrlFetchApp.fetch(
        'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + apiKey,
        { method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: data.idToken }), muteHttpExceptions: true }
      );
      if (check.getResponseCode() !== 200) {
        return json_({ ok: false, error: 'Sessione non valida: effettua nuovamente il login.' });
      }
    }

    const bytes = Utilities.base64Decode(data.imageBase64);
    const blob = Utilities.newBlob(bytes, data.imageMimeType || 'image/jpeg', data.fileName);
    const folderId = PropertiesService.getScriptProperties().getProperty(FOLDER_ID_KEY);
    const folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    return json_({ ok: true, url: file.getUrl(), id: file.getId(), name: file.getName() });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
