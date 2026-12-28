ALTER TABLE posts ADD COLUMN category TEXT NOT NULL DEFAULT '';
UPDATE posts SET category = 'japanese' WHERE slug = '2026-12-28-ec-site-replacement' AND category = '';
CREATE TABLE IF NOT EXISTS archive_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    intro TEXT NOT NULL,
    photo_url TEXT NOT NULL
);
