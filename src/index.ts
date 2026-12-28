import { env } from "cloudflare:workers";
import MarkdownIt from "markdown-it";

const markdown = new MarkdownIt({ html: false });

interface Post {
	title: string;
	body: string;
	source_url: string;
	published_on: string;
}

function renderPost(post: Post): Response {
	const title = markdown.utils.escapeHtml(post.title);
	const source = markdown.utils.escapeHtml(post.source_url);
	const date = markdown.utils.escapeHtml(post.published_on);
	const sourceLink = /^https?:\/\//i.test(post.source_url)
		? `<a href="${source}">원문 기사</a>`
		: "";
	const body = post.body
		.replace(/%%[\s\S]*?%%/g, "")
		.replace(/\[\[([^\]\n]+)\]\]/g, (_, target: string) => target.split("|").pop()?.split("/").pop() ?? "");

	return new Response(`<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
body { margin: 0 auto; max-width: 52rem; padding: 2rem 1rem 4rem; font: 1rem/1.75 system-ui, sans-serif; color: #20252b; }
h1, h2, h3 { line-height: 1.35; }
article { overflow-wrap: anywhere; }
a { color: #24558c; }
blockquote { margin-inline: 0; padding-inline-start: 1rem; border-inline-start: 3px solid #ccc; }
table { display: block; overflow-x: auto; border-collapse: collapse; }
th, td { padding: .35rem .65rem; border: 1px solid #ccc; }
pre { overflow-x: auto; }
</style>
</head>
<body><main><article>
<header><h1>${title}</h1><p><time datetime="${date}">${date}</time> · ${sourceLink}</p></header>
${markdown.render(body)}
</article></main></body>
</html>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export default {
	async fetch(request: Request): Promise<Response> {
		const { pathname } = new URL(request.url);

		if (pathname === "/") {
			return new Response(`Hello ${env.WORLD}!`);
		}

		const postPath = /^\/posts\/([a-z0-9-]+)$/.exec(pathname);
		if (request.method === "GET" && postPath) {
			const post = await env.POSTS.prepare(
				"SELECT title, body, source_url, published_on FROM posts WHERE slug = ?",
			).bind(postPath[1]).first<Post>();
			return post ? renderPost(post) : new Response("Post not found", { status: 404 });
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
