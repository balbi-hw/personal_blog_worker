export const categories = {
	"computer-science": "Computer Science",
	development: "Development",
	japanese: "Japanese",
	projects: "Projects",
	career: "Career",
	"japan-life": "Japan Life",
	reading: "Reading",
	writing: "Writing",
};

export type Category = keyof typeof categories;
export function isCategory(value: string): value is Category {
	return Object.hasOwn(categories, value);
}

export interface Profile {
	name: string;
	description: string;
	intro: string;
	photo_url: string;
}
export const defaultProfile: Profile = {
	name: "나의 아카이브",
	description: "배우고, 만들고, 살아가며 남긴 기록.",
	intro:
		"컴퓨터 과학과 개발, 일본어와 일본 생활을 중심으로 배운 것과 경험을 정리합니다. 읽은 글과 프로젝트에서 얻은 생각도 이곳에 모읍니다.",
	photo_url: "",
};
