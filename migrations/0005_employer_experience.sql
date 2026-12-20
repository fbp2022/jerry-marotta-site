-- Preserve the original records and source notes; retire the internal approval workflow.
CREATE TABLE IF NOT EXISTS logbook_qualifications (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
UPDATE logbook_records
SET payload=json_remove(
  CASE WHEN kind='flight' AND json_type(payload,'$.reviewFlags') IS NOT NULL
    AND json_type(payload,'$.sourceNotes') IS NULL
    THEN json_set(payload,'$.sourceNotes',json_extract(payload,'$.reviewFlags'))
    ELSE payload END,'$.status','$.reviewFlags'),
  revision=revision+1,updated_at=CURRENT_TIMESTAMP
WHERE kind IN ('flight','carryover','endorsement')
  AND (json_type(payload,'$.status') IS NOT NULL OR json_type(payload,'$.reviewFlags') IS NOT NULL);
UPDATE logbook_records
SET payload=json_set(payload,'$.checkpoint',json('{"through":"2025-07-05","source":"Latest paper logbook page: previous totals plus 14 entries, November 2024–July 2025","total":8235.3,"airplaneSEL":8235.3,"PIC":8192.3,"crossCountry":7414.4,"instructionGiven":7940,"night":239.7,"complex":366.7,"highPerformance":617.2}')),
  revision=revision+1,updated_at=CURRENT_TIMESTAMP
WHERE kind='carryover' AND id='career' AND json_type(payload,'$.checkpoint') IS NULL
  AND json_extract(payload,'$.total')=8088 AND json_extract(payload,'$.PIC')=8044.9;
