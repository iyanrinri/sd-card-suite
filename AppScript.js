function getLastDataRow(sheet, col) {
  const lastRow = sheet.getLastRow();
  if (lastRow === 0) return 0;
  const values = sheet.getRange(1, col, lastRow, 1).getValues();
  for (let i = values.length - 1; i >= 0; i--) {
    if (String(values[i][0]).trim() !== "") {
      return i + 1;
    }
  }
  return 0;
}

function writeBatch(ss, batch) {
  const sheetName = batch.sheetName || "Hours";
  const startCol = batch.startCol || 2;
  const rows = batch.rows || [];
  if (rows.length === 0) return 0;

  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  const startRow = getLastDataRow(sheet, startCol) + 1;
  sheet.getRange(startRow, startCol, rows.length, rows[0].length).setValues(rows);
  return rows.length;
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let totalInserted = 0;

    if (Array.isArray(payload.batches)) {
      for (const batch of payload.batches) {
        totalInserted += writeBatch(ss, batch);
      }
    } else {
      totalInserted += writeBatch(ss, payload);
    }

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, inserted: totalInserted }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
