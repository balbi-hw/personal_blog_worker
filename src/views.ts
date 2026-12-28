import MarkdownIt from "markdown-it";

const markdown = new MarkdownIt({ html: false });
export const escape = markdown.utils.escapeHtml;

export interface Post {
	slug: string;
	title: string;
	body: string;
	source_url: string;
	published_on: string;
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
input,textarea{font:inherit;padding:.55rem .7rem;border:1px solid #8a9384;border-radius:.35rem;background:#fff;color:var(--ink);width:100%}
textarea{min-height:16rem;resize:vertical}
button,.button{display:inline-block;border:1px solid var(--accent);border-radius:.4rem;background:var(--accent);color:white;font:inherit;font-weight:650;padding:.4rem .9rem;text-decoration:none;cursor:pointer}
.danger{background:#813832;border-color:#813832}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:1rem}
.error{color:#813832}
`;

export function page(title: string, content: string, status = 200, admin = false): Response {
	const headers = new Headers({ "Content-Type": "text/html; charset=utf-8" });
	if (admin) headers.set("Cache-Control", "no-store");
	return new Response(
		`<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} · 일본어 독해 노트</title><style>${styles}</style></head>
<body><div class="shell"><nav aria-label="주 메뉴"><a class="brand" href="/">일본어 독해 노트</a><a href="/admin">글 관리</a></nav>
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
<label>본문 (Markdown)<textarea name="body" required maxlength="100000">${escape(post.body)}</textarea></label>
<div class="actions"><button>저장</button><a href="/admin">취소</a>${deletion}</div>
</form></section>`,
		status,
		true,
	);
}
