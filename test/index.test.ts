import { env, exports, withEnv } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";
import worker from "../src/index";

it("allows a publisher token to list and create posts without admin access", async () => {
	await env.POSTS.exec(
		"CREATE TABLE IF NOT EXISTS posts (slug TEXT PRIMARY KEY, title TEXT, body TEXT, source_url TEXT, published_on TEXT, category TEXT DEFAULT '')",
	);
	await withEnv(
		{
			POSTS: env.POSTS,
			ADMIN_PASSWORD: "local-admin-test",
			BLOG_PUBLISH_TOKEN: "local-publisher-test",
		},
		async () => {
			const base = "https://example.com";
			const endpoint = base + "/api/publish/posts";
			const headers = { authorization: "Bearer local-publisher-test" };
			expect((await worker.fetch(new Request(endpoint, { method: "POST" }))).status).toBe(401);
			expect((await worker.fetch(new Request(base + "/admin", { headers }))).status).toBe(401);
			const created = await worker.fetch(
				new Request(endpoint, {
					method: "POST",
					headers,
					body: new URLSearchParams({
						title: "Publisher test",
						body: "Test body",
						published_on: "2026-12-30",
					}),
				}),
			);
			expect(created.status).toBe(303);
			const response = await worker.fetch(new Request(endpoint, { headers }));
			expect(await response.json()).toMatchObject({
				posts: expect.arrayContaining([
					expect.objectContaining({ title: "Publisher test", published_on: "2026-12-30" }),
				]),
			});
		},
	);
});

it("renders the post index and links to published posts", async () => {
	await env.POSTS.exec(
		"CREATE TABLE IF NOT EXISTS posts (slug TEXT PRIMARY KEY, title TEXT, body TEXT, source_url TEXT, published_on TEXT, category TEXT DEFAULT '')",
	);
	await env.POSTS.prepare(
		"INSERT INTO posts (slug, title, body, source_url, published_on) VALUES (?, ?, ?, ?, ?)",
	)
		.bind("sample", "Sample & post", "Markdown body", "", "2026-12-28")
		.run();
	await env.POSTS.exec(
		"CREATE TABLE IF NOT EXISTS archive_profile (id INTEGER PRIMARY KEY, name TEXT, description TEXT, intro TEXT, photo_url TEXT)",
	);
	const response = await exports.default.fetch("https://example.com/");
	expect(response.status).toBe(200);
	const html = await response.text();
	expect(html).toContain('href="/posts/sample"');
	expect(html).toContain("Sample &amp; post");
});

it("creates, updates and deletes a post through authenticated admin forms", async () => {
	await env.POSTS.exec(
		"CREATE TABLE IF NOT EXISTS posts (slug TEXT PRIMARY KEY, title TEXT, body TEXT, source_url TEXT, published_on TEXT, category TEXT DEFAULT '')",
	);
	await withEnv({ POSTS: env.POSTS, ADMIN_PASSWORD: "local-crud-test" }, async () => {
		const base = "https://example.com";
		const authorization = `Basic ${btoa("admin:local-crud-test")}`;
		const send = (path: string, title?: string) =>
			worker.fetch(
				new Request(base + path, {
					method: "POST",
					headers: { authorization, origin: base },
					body: new URLSearchParams({
						title: title ?? "",
						body: "**Markdown** body",
						source_url: "",
						published_on: "2026-12-28",
					}),
				}),
			);

		expect((await worker.fetch(new Request(base + "/admin"))).status).toBe(401);
		const blocked = await worker.fetch(
			new Request(base + "/admin/posts", {
				method: "POST",
				headers: { authorization, origin: "https://elsewhere.example" },
			}),
		);
		expect(blocked.status).toBe(403);

		const created = await send("/admin/posts", "First title");
		expect(created.status).toBe(303);
		const url = created.headers.get("Location") ?? "";
		const slug = new URL(url).pathname.split("/").pop();
		const post = await worker.fetch(new Request(url));
		expect(await post.text()).toContain("<strong>Markdown</strong>");

		const updated = await send(`/admin/posts/${slug}`, "Updated title");
		expect(updated.status).toBe(303);
		expect(await (await worker.fetch(new Request(url))).text()).toContain("Updated title");

		const deleted = await send(`/admin/posts/${slug}/delete`);
		expect(deleted.status).toBe(303);
		expect((await worker.fetch(new Request(url))).status).toBe(404);
	});
});
