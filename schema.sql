CREATE TABLE IF NOT EXISTS posts (
    slug TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    source_url TEXT NOT NULL,
    published_on TEXT NOT NULL
);
