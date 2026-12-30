/**
 * Receives leads from getcrm.bizgenix.ai and upserts them into the "Leads" tab.
 * Setup steps are in README.md next to this file.
 * @OnlyCurrentDoc
 */
var SHEET_NAME = "Leads";
var ID_COLUMN = 1;
var LEAD_COLUMNS = 13; // A:M, written on every lead update
var BOOKING_COLUMN = 14; // N:P, written on booking updates
// Q:S (call status, owner, notes) belong to the sales team and are never written.

/** Run once from the editor. Creates the secret that the website must send. */
function setup() {
  var properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty("LEADS_SHEET_SECRET"))
    properties.setProperty(
      "LEADS_SHEET_SECRET",
      (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""),
    );
  SpreadsheetApp.getActive().getSheetByName(SHEET_NAME).getName();
}

/** Optional check from the editor: writes one test row. Clear it afterwards. */
function testLead() {
  var result = doPost({
    postData: {
      contents: JSON.stringify({
        secret:
          PropertiesService.getScriptProperties().getProperty(
            "LEADS_SHEET_SECRET",
          ),
        lead: {
          lead_id: "test-lead",
          created_at: new Date().toISOString(),
          name: "Test lead",
          company: "Test company",
          phone: "+910000000000",
          email: "test@example.com",
          kind: "DEMO_BOOKING",
          utm_source: "meta",
          utm_campaign: "getcrm_pilot",
          utm_content: "video_a",
        },
        booking: { status: "CONFIRMED", start_at: new Date().toISOString() },
      }),
    },
  });
  console.log(result.getContent());
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var data = JSON.parse(e.postData.contents);
    var secret =
      PropertiesService.getScriptProperties().getProperty("LEADS_SHEET_SECRET");
    if (!secret || data.secret !== secret) return reply(false);
    lock.waitLock(10000);
    var sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
    var lead = data.lead;
    var row = findRow(sheet, lead.lead_id) || firstEmptyRow(sheet);
    sheet
      .getRange(row, 1, 1, LEAD_COLUMNS)
      .setValues([
        [
          text(lead.lead_id),
          new Date(lead.created_at),
          text(lead.name),
          text(lead.company),
          text(lead.phone),
          text(lead.email),
          lead.kind === "DEMO_BOOKING" ? "Demo" : "Plan enquiry",
          text(lead.team_size),
          text(lead.industry),
          text(lead.challenge),
          text(lead.utm_source || "direct"),
          text(lead.utm_campaign),
          text(lead.utm_content),
        ],
      ]);
    if (data.booking)
      sheet
        .getRange(row, BOOKING_COLUMN, 1, 3)
        .setValues([
          [
            text(data.booking.status),
            new Date(data.booking.start_at),
            text(data.booking.presenter),
          ],
        ]);
    SpreadsheetApp.flush();
    return reply(true);
  } catch (error) {
    console.error(error);
    return reply(false);
  } finally {
    lock.releaseLock();
  }
}
function findRow(sheet, id) {
  var ids = sheet.getRange(1, ID_COLUMN, sheet.getMaxRows(), 1).getValues();
  for (var i = 1; i < ids.length; i++)
    if (String(ids[i][0]) === String(id)) return i + 1;
  return 0;
}
// getLastRow() would count dropdown rows filled in by the team, so check IDs.
function firstEmptyRow(sheet) {
  var ids = sheet.getRange(1, ID_COLUMN, sheet.getMaxRows(), 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--)
    if (ids[i][0] !== "") {
      if (i + 2 > sheet.getMaxRows()) sheet.insertRowsAfter(i + 1, 200);
      return i + 2;
    }
  return 2;
}
// The apostrophe keeps phone numbers as text and stops visitors' input
// from being run as a formula.
function text(value) {
  return value ? "'" + String(value) : "";
}
function reply(ok) {
  return ContentService.createTextOutput(
    JSON.stringify({ ok: ok }),
  ).setMimeType(ContentService.MimeType.JSON);
}
