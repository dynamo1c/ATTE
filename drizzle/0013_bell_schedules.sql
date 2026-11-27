CREATE TABLE "bell_period" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "bell_period_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"department_id" integer,
	"saturday" boolean DEFAULT false NOT NULL,
	"ordinal" smallint NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	CONSTRAINT "bell_period_owner_ordinal" UNIQUE NULLS NOT DISTINCT("department_id","saturday","ordinal"),
	CONSTRAINT "bell_period_time_order" CHECK ("bell_period"."ends_at" > "bell_period"."starts_at")
);
--> statement-breakpoint
ALTER TABLE "period" DROP CONSTRAINT "period_time_order";--> statement-breakpoint
ALTER TABLE "bell_period" ADD CONSTRAINT "bell_period_department_id_department_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."department"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bell_period" ADD CONSTRAINT "bell_period_ordinal_period_ordinal_fk" FOREIGN KEY ("ordinal") REFERENCES "public"."period"("ordinal") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Keep today's timings as the college's weekday schedule before the old columns go.
INSERT INTO "bell_period" ("department_id", "saturday", "ordinal", "starts_at", "ends_at") SELECT NULL, false, "ordinal", "starts_at", "ends_at" FROM "period";--> statement-breakpoint
ALTER TABLE "period" DROP COLUMN "starts_at";--> statement-breakpoint
ALTER TABLE "period" DROP COLUMN "ends_at";--> statement-breakpoint
-- Period numbers up to 12, so a department can have more periods than before.
INSERT INTO "period" ("ordinal", "label") SELECT g, 'P' || g FROM generate_series(1, 12) g ON CONFLICT ("ordinal") DO NOTHING;--> statement-breakpoint
-- Every department's timings: its own rows if it has any, else the college's. Saturday uses its own row for a
-- period when there is one, else the weekday time (so a Saturday following another day's timetable still has times).
CREATE VIEW "bell_time" AS
WITH src AS (
  SELECT d.id AS department_id,
         CASE WHEN EXISTS (SELECT 1 FROM bell_period b WHERE b.department_id = d.id) THEN d.id END AS owner
  FROM department d
)
SELECT src.department_id, sat.saturday, w.ordinal,
       coalesce(s.starts_at, w.starts_at) AS starts_at,
       coalesce(s.ends_at, w.ends_at) AS ends_at
FROM src
CROSS JOIN (VALUES (false), (true)) AS sat(saturday)
JOIN bell_period w ON w.department_id IS NOT DISTINCT FROM src.owner AND NOT w.saturday
LEFT JOIN bell_period s ON sat.saturday AND s.saturday AND s.department_id IS NOT DISTINCT FROM src.owner AND s.ordinal = w.ordinal;--> statement-breakpoint
-- Start and end time of each class session, from its department's timings on that weekday.
CREATE VIEW "session_time" AS
SELECT cs.id AS session_id, bs.starts_at, be.ends_at
FROM class_session cs
JOIN course_offering o ON o.id = cs.offering_id
JOIN class_group cg ON cg.id = o.class_group_id
JOIN bell_time bs ON bs.department_id = cg.department_id AND bs.saturday = (extract(isodow FROM cs.date) = 6) AND bs.ordinal = cs.start_period
JOIN bell_time be ON be.department_id = cg.department_id AND be.saturday = (extract(isodow FROM cs.date) = 6) AND be.ordinal = cs.end_period;
