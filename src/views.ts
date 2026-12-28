import { categories, isCategory, type Profile } from "./archive";
import MarkdownIt from "markdown-it";

const markdown = new MarkdownIt({ html: false });
export const escape = markdown.utils.escapeHtml;

export interface Post {
	slug: string;
	title: string;
	body: string;
	source_url: string;
	published_on: string;
	category?: string;
}

const styles = `
:root{color-scheme:light;--ink:#242a22;--muted:#5c6256;--paper:#f7f5ed;--line:#d9d9cb;--accent:#345744}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:1rem/1.7 system-ui,sans-serif}
a{color:var(--accent);text-underline-offset:.2em}
.shell{width:min(100% - 2rem,68rem);margin:auto}
nav{display:flex;justify-content:space-between;align-items:center;padding:1.3rem 0;border-bottom:1px solid var(--line);gap:1rem}
.brand{font-weight:750;color:var(--ink);text-decoration:none}
.hero{margin:2.5rem 0 3rem;padding:clamp(1.5rem,6vw,4.5rem);background:#e7ebda;border:1px solid #d4dbc6;border-radius:1.2rem}
h1,h2,h3,p{margin-top:0}
h1{font-size:clamp(2.2rem,7vw,4.6rem);line-height:1.1;letter-spacing:-.055em;margin-bottom:1rem}
.hero p{color:var(--muted);margin:0}
.list{list-style:none;padding:0;margin:0}
.list li{padding:1rem 0;border-top:1px solid var(--line)}
.list a{font-size:1.13rem;font-weight:650}
time,.muted{color:var(--muted);font-size:.92rem}
.list time{display:block}
main{padding-bottom:4rem}
.article,.admin{max-width:52rem;margin:2.5rem auto 0;overflow-wrap:anywhere}
.article h1,.admin h1{font-size:clamp(1.8rem,5vw,3rem)}
article blockquote{margin-inline:0;padding-inline-start:1rem;border-inline-start:3px solid var(--line)}
article table{display:block;overflow:auto;border-collapse:collapse}
td,th{border:1px solid var(--line);padding:.4rem .6rem}
pre{overflow:auto}
label{display:grid;gap:.25rem;margin-bottom:1rem;font-weight:650}
input,textarea,select{font:inherit;padding:.55rem .7rem;border:1px solid #8a9384;border-radius:.35rem;background:#fff;color:var(--ink);width:100%}
textarea{min-height:16rem;resize:vertical}
button,.button{display:inline-block;border:1px solid var(--accent);border-radius:.4rem;background:var(--accent);color:white;font:inherit;font-weight:650;padding:.4rem .9rem;text-decoration:none;cursor:pointer}
.danger{background:#813832;border-color:#813832}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:1rem}
.error{color:#813832}

.hero{position:relative;isolation:isolate;display:flex;align-items:end;min-height:clamp(13rem,32vw,22rem);padding:clamp(1.5rem,5vw,4rem);margin:1.5rem 0 2rem;overflow:hidden;border:0;background:#273b30;color:#fff}
.hero img,.hero::after{position:absolute;inset:0;width:100%;height:100%;z-index:-1}
.hero img{object-fit:cover;object-position:50% 58%}
.hero::after{content:"";background:linear-gradient(85deg,rgba(16,27,20,.91),rgba(16,27,20,.63) 55%,rgba(16,27,20,.23))}
.hero h1{margin-bottom:.4rem}
.hero p{color:#fff}
.archive-grid{display:grid;grid-template-columns:minmax(13rem,17rem) minmax(0,1fr);gap:clamp(1rem,4vw,3rem);align-items:start}
.widgets{display:grid;gap:.9rem}
.widget,.feed{border:1px solid var(--line);border-radius:.8rem;background:#fffefa;padding:1.15rem}
.widget h2{font-size:1rem;margin:0 0 .5rem}
.widget p{color:var(--muted);font-size:.9rem;margin:0}
.profile{display:flex;gap:.8rem;align-items:center}
.profile h2{margin:0}
.avatar{width:3.25rem;height:3.25rem;flex:none;border-radius:50%;object-fit:cover}
.avatar-empty{display:grid;place-items:center;background:#dce5d6;color:#315841;font:700 1.4rem Georgia,serif}
.intro-text{white-space:pre-wrap;overflow-wrap:anywhere}
.category-list{list-style:none;padding:0;margin:0}
.category-list a{display:block;text-decoration:none;padding:.3rem .5rem;border-radius:.3rem}
.category-list a:hover,.category-list a[aria-current]{background:#e7edde;color:#284b38;font-weight:650}
.feed{padding:clamp(1rem,4vw,2rem);scroll-margin-top:1rem}
.feed h2{font-size:1.25rem;margin-bottom:1rem}
@media(max-width:42rem){.archive-grid{grid-template-columns:1fr}.category-list{display:flex;flex-wrap:wrap;gap:.15rem .4rem}.feed{grid-row:1}}

`;

export function page(title: string, content: string, status = 200, admin = false): Response {
	const headers = new Headers({ "Content-Type": "text/html; charset=utf-8" });
	if (admin) headers.set("Cache-Control", "no-store");
	return new Response(
		`<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} · 나의 아카이브</title><style>${styles}</style></head>
<body><div class="shell"><nav aria-label="주 메뉴"><a class="brand" href="/">나의 아카이브</a><a href="/admin">글 관리</a></nav>
<main>${content}</main></div></body></html>`,
		{ status, headers },
	);
}

type PostSummary = Pick<Post, "slug" | "title" | "published_on">;

export function postList(posts: PostSummary[], admin = false): string {
	if (!posts.length) return '<p class="muted">아직 등록된 글이 없습니다.</p>';
	return `<ul class="list">${posts
		.map((post) => {
			const path = admin ? "/admin/posts/" : "/posts/";
			return `<li><time datetime="${escape(post.published_on)}">${escape(post.published_on)}</time>
<a href="${path}${encodeURIComponent(post.slug)}">${escape(post.title)}</a></li>`;
		})
		.join("")}</ul>`;
}

export function renderPost(post: Post): Response {
	const sourceLink = /^https?:\/\//i.test(post.source_url)
		? ` · <a href="${escape(post.source_url)}">원문 기사</a>`
		: "";
	const body = post.body
		.replace(/%%[\s\S]*?%%/g, "")
		.replace(
			/\[\[([^\]\n]+)\]\]/g,
			(_, target: string) => target.split("|").pop()?.split("/").pop() ?? "",
		);
	const date = escape(post.published_on);

	return page(
		post.title,
		`<article class="article"><header>
<p><a href="/">← 글 목록</a></p><h1>${escape(post.title)}</h1>
<p><time datetime="${date}">${date}</time>${sourceLink}</p>
</header>${markdown.render(body)}</article>`,
	);
}

export function postForm(post: Post, editing: boolean, error = "", status = 200): Response {
	const action = editing ? `/admin/posts/${encodeURIComponent(post.slug)}` : "/admin/posts";
	const title = editing ? "글 수정" : "글 작성";
	const deletion = editing ? `<a href="${action}/delete">글 삭제</a>` : "";
	return page(
		title,
		`<section class="admin"><h1>${title}</h1>
${error ? `<p class="error" role="alert">${escape(error)}</p>` : ""}
<form method="post" action="${action}">
<label>제목<input name="title" required maxlength="300" value="${escape(post.title)}"></label>
<label>날짜<input name="published_on" type="date" required value="${escape(post.published_on)}"></label>
<label>원문 URL<input name="source_url" type="url" maxlength="2048" value="${escape(post.source_url)}"></label>
<label>카테고리<select name="category"><option value="">미분류</option>${Object.entries(categories)
			.map(
				([key, label]) =>
					`<option value="${key}"${post.category === key ? " selected" : ""}>${label}</option>`,
			)
			.join("")}</select></label>
<label>본문 (Markdown)<textarea name="body" required maxlength="100000">${escape(post.body)}</textarea></label>
<div class="actions"><button>저장</button><a href="/admin">취소</a>${deletion}</div>
</form></section>`,
		status,
		true,
	);
}

export function renderArchive(posts: PostSummary[], profile: Profile, category: string): Response {
	const selected = isCategory(category) ? categories[category] : "최근 글";
	const cover =
		"https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=1600&q=80";
	const photo = profile.photo_url
		? `<img class="avatar" src="${escape(profile.photo_url)}" alt="" referrerpolicy="no-referrer">`
		: '<span class="avatar avatar-empty" aria-hidden="true">A</span>';
	const categoryLinks = Object.entries(categories)
		.map(
			([key, label]) =>
				`<li><a href="/?category=${key}#posts"${key === category ? ' aria-current="page"' : ""}>${label}</a></li>`,
		)
		.join("");

	return page(
		selected,
		`<header class="hero">
<img src="${cover}" alt="" fetchpriority="high" referrerpolicy="no-referrer">
<div class="hero-content"><h1>나의 아카이브</h1><p>배움과 일상의 기록</p></div>
</header>
<div class="archive-grid">
<aside class="widgets" aria-label="프로필과 카테고리">
<section class="widget profile">${photo}<div><h2>${escape(profile.name)}</h2>
<p>${escape(profile.description)}</p></div></section>
<section class="widget"><h2>소개</h2><p class="intro-text">${escape(profile.intro)}</p></section>
<section class="widget"><h2>카테고리</h2><ul class="category-list">
<li><a href="/#posts"${category ? "" : ' aria-current="page"'}>전체 글</a></li>${categoryLinks}</ul></section>
</aside>
<section class="feed" id="posts" aria-labelledby="recent"><h2 id="recent">${selected}</h2>${postList(posts)}</section>
</div>`,
	);
}

export function profileForm(profile: Profile, error = ""): Response {
	return page(
		"소개 편집",
		`<section class="admin"><h1>소개 편집</h1>
${error ? `<p class="error" role="alert">${escape(error)}</p>` : ""}
<form method="post" action="/admin/profile">
<label>표시 이름<input name="name" required maxlength="80" value="${escape(profile.name)}"></label>
<label>한 줄 설명<input name="description" maxlength="200" value="${escape(profile.description)}"></label>
<label>소개<textarea name="intro" maxlength="3000">${escape(profile.intro)}</textarea></label>
<label>프로필 사진 URL<input name="photo_url" type="url" maxlength="2048" value="${escape(profile.photo_url)}"></label>
<div class="actions"><button>저장</button><a href="/admin">취소</a></div></form></section>`,
		error ? 400 : 200,
		true,
	);
}
