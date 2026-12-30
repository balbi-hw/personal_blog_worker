import { env } from "cloudflare:workers";
import {
	escape,
	page,
	postForm,
	postList,
	profileForm,
	renderArchive,
	renderPost,
	type Post,
} from "./views";

import { defaultProfile, isCategory, type Profile } from "./archive";

type PostSummary = Pick<Post, "slug" | "title" | "published_on">;

async function listPosts(category = ""): Promise<PostSummary[]> {
	const query = "SELECT slug, title, published_on FROM posts";
	const sort = "ORDER BY published_on DESC, slug DESC";
	const statement = category
		? env.POSTS.prepare(`${query} WHERE category = ? ${sort}`).bind(category)
		: env.POSTS.prepare(`${query} ${sort}`);
	return (await statement.all<PostSummary>()).results;
}

async function getProfile(): Promise<Profile> {
	return (
		(await env.POSTS.prepare(
			"SELECT name, description, intro, photo_url FROM archive_profile WHERE id = 1",
		).first<Profile>()) ?? defaultProfile
	);
}

async function saveProfile(request: Request, url: URL): Promise<Response> {
	const data = await request.formData().catch(() => null);
	if (!data) return new Response("소개 양식을 읽을 수 없습니다.", { status: 400 });
	const profile: Profile = {
		name: readField(data, "name"),
		description: readField(data, "description"),
		intro: readField(data, "intro"),
		photo_url: readField(data, "photo_url"),
	};
	if (
		!profile.name ||
		profile.name.length > 80 ||
		profile.description.length > 200 ||
		profile.intro.length > 3000 ||
		profile.photo_url.length > 2048 ||
		(profile.photo_url && URL.parse(profile.photo_url)?.protocol !== "https:")
	) {
		return profileForm(profile, "이름과 글자 수를 확인하고, 사진에는 HTTPS 주소를 입력해 주세요.");
	}
	await env.POSTS.prepare(
		"INSERT INTO archive_profile (id, name, description, intro, photo_url) VALUES (1, ?, ?, ?, ?) " +
			"ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, intro = excluded.intro, photo_url = excluded.photo_url",
	)
		.bind(profile.name, profile.description, profile.intro, profile.photo_url)
		.run();
	return Response.redirect(new URL("/", url).href, 303);
}
function findPost(slug: string): Promise<Post | null> {
	return env.POSTS.prepare(
		"SELECT slug, title, body, source_url, published_on, category FROM posts WHERE slug = ?",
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

function matchesAuthorization(request: Request, authorization: string): boolean {
	const expected = new TextEncoder().encode(authorization);
	const provided = new TextEncoder().encode(request.headers.get("Authorization") ?? "");
	return expected.length === provided.length && crypto.subtle.timingSafeEqual(expected, provided);
}

function adminAuthorization(request: Request): Response | null {
	const { ADMIN_PASSWORD } = env as typeof env & { ADMIN_PASSWORD?: string };
	if (!ADMIN_PASSWORD) return new Response("관리자 설정이 필요합니다.", { status: 503 });
	const bytes = new TextEncoder().encode(`admin:${ADMIN_PASSWORD}`);
	if (matchesAuthorization(request, `Basic ${btoa(String.fromCharCode(...bytes))}`)) return null;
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
		category: readField(data, "category"),
	};

	if (!validPost(post) || (post.category && !isCategory(post.category)))
		return postForm(post, slug !== undefined, "제목, 날짜, 본문과 원문 URL을 확인해 주세요.", 400);

	const statement = slug
		? "UPDATE posts SET title = ?, body = ?, source_url = ?, published_on = ?, category = ? WHERE slug = ?"
		: "INSERT INTO posts (title, body, source_url, published_on, category, slug) VALUES (?, ?, ?, ?, ?, ?)";
	const result = await env.POSTS.prepare(statement)
		.bind(post.title, post.body, post.source_url, post.published_on, post.category ?? "", post.slug)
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

	if (pathname === "/admin/profile") {
		if (request.method === "GET") return profileForm(await getProfile());
		if (request.method === "POST") return saveProfile(request, url);
	}

	if (request.method === "GET" && pathname === "/admin") {
		return page(
			"글 관리",
			`<section class="admin"><h1>글 관리</h1>
<p class="actions"><a class="button" href="/admin/posts/new">새 글</a><a href="/admin/profile">소개 편집</a></p>${postList(await listPosts(), true)}</section>`,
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

async function publisher(request: Request, url: URL): Promise<Response> {
	const { BLOG_PUBLISH_TOKEN } = env as typeof env & { BLOG_PUBLISH_TOKEN?: string };
	if (!BLOG_PUBLISH_TOKEN) return notFound();
	if (!matchesAuthorization(request, `Bearer ${BLOG_PUBLISH_TOKEN}`)) {
		return new Response("Publisher authentication required", {
			status: 401,
			headers: { "WWW-Authenticate": "Bearer", "Cache-Control": "no-store" },
		});
	}
	if (request.method === "GET") {
		return Response.json(
			{ posts: await listPosts() },
			{
				headers: { "Cache-Control": "no-store" },
			},
		);
	}
	if (request.method === "POST") return savePost(request, url);
	return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
}

export default {
	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		const { pathname } = url;
		if (pathname === "/api/publish/posts") return publisher(request, url);
		if (pathname === "/admin" || pathname.startsWith("/admin/")) return admin(request, url);

		if (request.method === "GET" && pathname === "/") {
			const selection = url.searchParams.get("category") ?? "";
			const category = isCategory(selection) ? selection : "";
			const [posts, profile] = await Promise.all([listPosts(category), getProfile()]);
			return renderArchive(posts, profile, category);
		}

		const postPath = /^\/posts\/([a-z0-9-]+)$/.exec(pathname);
		if (request.method === "GET" && postPath) {
			const post = await findPost(postPath[1]);
			return post ? renderPost(post) : notFound();
		}
		return notFound();
	},
} satisfies ExportedHandler;
