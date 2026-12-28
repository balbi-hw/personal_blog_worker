import { env } from "cloudflare:workers";
import { escape, page, postForm, postList, renderPost, type Post } from "./views";

type PostSummary = Pick<Post, "slug" | "title" | "published_on">;

async function listPosts(): Promise<PostSummary[]> {
	const { results } = await env.POSTS.prepare(
		"SELECT slug, title, published_on FROM posts ORDER BY published_on DESC, slug DESC",
	).all<PostSummary>();
	return results;
}

function findPost(slug: string): Promise<Post | null> {
	return env.POSTS.prepare(
		"SELECT slug, title, body, source_url, published_on FROM posts WHERE slug = ?",
	)
		.bind(slug)
		.first<Post>();
}

function notFound(): Response {
	return page(
		"글을 찾을 수 없습니다",
		'<section class="article"><h1>글을 찾을 수 없습니다</h1><a href="/">글 목록으로</a></section>',
		404,
	);
}

function adminAuthorization(request: Request): Response | null {
	const { ADMIN_PASSWORD } = env as typeof env & { ADMIN_PASSWORD?: string };
	if (!ADMIN_PASSWORD) return new Response("관리자 설정이 필요합니다.", { status: 503 });
	const bytes = new TextEncoder().encode(`admin:${ADMIN_PASSWORD}`);
	const expected = new TextEncoder().encode(`Basic ${btoa(String.fromCharCode(...bytes))}`);
	const provided = new TextEncoder().encode(request.headers.get("Authorization") ?? "");
	if (expected.length === provided.length && crypto.subtle.timingSafeEqual(expected, provided))
		return null;
	return new Response("관리자 인증이 필요합니다.", {
		status: 401,
		headers: {
			"WWW-Authenticate": 'Basic realm="Blog administration", charset="UTF-8"',
			"Cache-Control": "no-store",
		},
	});
}

function readField(data: FormData, name: string): string {
	const value = data.get(name);
	return typeof value === "string" ? value.trim() : "";
}

function validPost(post: Post): boolean {
	const { title, body, source_url, published_on } = post;
	if (!title || title.length > 300 || !body || body.length > 100000 || source_url.length > 2048)
		return false;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(published_on)) return false;
	const date = new Date(published_on);
	if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== published_on)
		return false;
	if (!source_url) return true;
	const source = URL.parse(source_url);
	return source?.protocol === "https:" || source?.protocol === "http:";
}

async function savePost(request: Request, url: URL, slug?: string): Promise<Response> {
	const data = await request.formData().catch(() => null);
	if (!data) return new Response("글 양식을 읽을 수 없습니다.", { status: 400 });

	const post: Post = {
		slug: slug ?? crypto.randomUUID(),
		title: readField(data, "title"),
		body: readField(data, "body"),
		source_url: readField(data, "source_url"),
		published_on: readField(data, "published_on"),
	};

	if (!validPost(post))
		return postForm(post, slug !== undefined, "제목, 날짜, 본문과 원문 URL을 확인해 주세요.", 400);

	const statement = slug
		? "UPDATE posts SET title = ?, body = ?, source_url = ?, published_on = ? WHERE slug = ?"
		: "INSERT INTO posts (title, body, source_url, published_on, slug) VALUES (?, ?, ?, ?, ?)";
	const result = await env.POSTS.prepare(statement)
		.bind(post.title, post.body, post.source_url, post.published_on, post.slug)
		.run();
	if (!result.meta.changes) return notFound();
	return Response.redirect(new URL(`/posts/${post.slug}`, url).href, 303);
}

async function admin(request: Request, url: URL): Promise<Response> {
	const denied = adminAuthorization(request);
	if (denied) return denied;
	const { pathname } = url;
	if (request.method === "POST" && request.headers.get("Origin") !== url.origin) {
		return new Response("Forbidden", { status: 403 });
	}

	if (request.method === "GET" && pathname === "/admin") {
		return page(
			"글 관리",
			`<section class="admin"><h1>글 관리</h1>
<p><a class="button" href="/admin/posts/new">새 글</a></p>${postList(await listPosts(), true)}</section>`,
			200,
			true,
		);
	}
	if (request.method === "GET" && pathname === "/admin/posts/new") {
		return postForm(
			{
				slug: "",
				title: "",
				body: "",
				source_url: "",
				published_on: new Date().toISOString().slice(0, 10),
			},
			false,
		);
	}
	if (request.method === "POST" && pathname === "/admin/posts") return savePost(request, url);

	const path = /^\/admin\/posts\/([a-z0-9-]+)(\/delete)?$/.exec(pathname);
	if (!path) return notFound();
	const [, slug, deleting] = path;

	if (request.method === "POST" && deleting) {
		const result = await env.POSTS.prepare("DELETE FROM posts WHERE slug = ?").bind(slug).run();
		return result.meta.changes ? Response.redirect(new URL("/admin", url).href, 303) : notFound();
	}
	if (request.method === "POST") return savePost(request, url, slug);
	if (request.method !== "GET") return notFound();

	const post = await findPost(slug);
	if (!post) return notFound();
	if (!deleting) return postForm(post, true);
	return page(
		"글 삭제",
		`<section class="admin"><h1>글 삭제</h1>
<p>“${escape(post.title)}” 글을 삭제하시겠어요?</p>
<form class="actions" method="post" action="/admin/posts/${encodeURIComponent(slug)}/delete">
<button class="danger">삭제</button><a href="/admin/posts/${encodeURIComponent(slug)}">취소</a></form></section>`,
		200,
		true,
	);
}

export default {
	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		const { pathname } = url;
		if (pathname === "/admin" || pathname.startsWith("/admin/")) return admin(request, url);

		if (request.method === "GET" && pathname === "/") {
			return page(
				"홈",
				`<header class="hero"><h1>일본어 독해 노트</h1>
<p>일본어로 읽은 IT·비즈니스 기사와 공부한 표현을 기록합니다.</p></header>
<section aria-labelledby="recent"><h2 id="recent">최근 글</h2>${postList(await listPosts())}</section>`,
			);
		}

		const postPath = /^\/posts\/([a-z0-9-]+)$/.exec(pathname);
		if (request.method === "GET" && postPath) {
			const post = await findPost(postPath[1]);
			return post ? renderPost(post) : notFound();
		}
		return notFound();
	},
} satisfies ExportedHandler;
