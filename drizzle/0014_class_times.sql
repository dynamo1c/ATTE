ALTER TABLE "class_session" ADD COLUMN "starts_at" time;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "ends_at" time;--> statement-breakpoint
ALTER TABLE "day_end" ADD COLUMN "from_time" time;--> statement-breakpoint
ALTER TABLE "timetable_slot" ADD COLUMN "starts_at" time;--> statement-breakpoint
ALTER TABLE "timetable_slot" ADD COLUMN "ends_at" time;--> statement-breakpoint
ALTER TABLE "timetable_slot" ADD COLUMN "activity" text;--> statement-breakpoint
-- Classes get real times (decided 2026-11-27): copy each one's current period time, then 0015 drops period numbers.
UPDATE "timetable_slot" ts SET "starts_at" = s.starts_at, "ends_at" = e.ends_at
FROM "timetable_version" v, "class_group" cg, "bell_time" s, "bell_time" e
WHERE v.id = ts.version_id AND cg.id = v.class_group_id
  AND s.department_id = cg.department_id AND s.saturday = (ts.weekday = 6) AND s.ordinal = ts.start_period
  AND e.department_id = cg.department_id AND e.saturday = (ts.weekday = 6) AND e.ordinal = ts.end_period;--> statement-breakpoint
UPDATE "class_session" cs SET "starts_at" = p.starts_at, "ends_at" = p.ends_at FROM "session_time" p WHERE p.session_id = cs.id;--> statement-breakpoint
UPDATE "day_end" de SET "from_time" = b.starts_at
FROM "class_group" cg, "bell_time" b
WHERE cg.id = de.class_group_id AND b.department_id = cg.department_id AND b.saturday = (extract(isodow FROM de.date) = 6) AND b.ordinal = de.from_period;
