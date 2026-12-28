import { env } from "cloudflare:workers";

const samplePost = {
	id: 1,
	title: "일본어 독해 테스트 기록",
	body: "新しい技術についての記事を読みました。",
};

export default {
	async fetch(request: Request): Promise<Response> {
		const { pathname } = new URL(request.url);

		if (pathname === "/") {
			return new Response(`Hello ${env.WORLD}!`);
		}

		if (pathname === "/posts/1" && request.method === "GET") {
			return Response.json(samplePost);
		}

		if (pathname === "/api/posts" && request.method === "POST") {
			const post = await request.json<{ title?: unknown; body?: unknown }>().catch(() => null);
			if (
				typeof post?.title !== "string" ||
				typeof post?.body !== "string" ||
				!post.title.trim() ||
				!post.body.trim()
			) {
				return Response.json({ error: "title and body are required" }, { status: 400 });
			}

			return Response.json({
				received: { title: post.title, body: post.body },
				saved: false,
			});
		}

		return Response.json({ error: "Not found" }, { status: 404 });
	},
} satisfies ExportedHandler;
