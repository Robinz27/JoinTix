CREATE TABLE "banners" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"title" text NOT NULL,
	"href" text DEFAULT '' NOT NULL,
	"image" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "banners_position_idx" ON "banners" USING btree ("position");--> statement-breakpoint
-- The two banners the home page showed from src/lib/banners.ts, so it looks the same. No link: the events they
-- pointed at (/events/aeden-bangkok, /events/burning-city) don't exist; set one in หลังบ้าน → แบนเนอร์
INSERT INTO "banners" ("title", "href", "image", "position") VALUES
	('Anyma presents ÆDEN Bangkok 5 ธันวาคม 2569 ที่ MCOT Land', '', '/banners/aeden-bangkok.png', 0),
	('Burning City 30–31 ตุลาคม 7 เวที 60 ดีเจ', '', '/banners/burning-city.jpeg', 1);