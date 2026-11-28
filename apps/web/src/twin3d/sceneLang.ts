// The 3D scene builds its own DOM (tooltips, loading text, cards), outside React. App.tsx keeps this in step with the
// language switch (i18n.tsx); scene code calls st("English", "عربي").
let lang: "ar" | "en" = "ar";

export const setSceneLang = (l: "ar" | "en") => {
  lang = l;
};

export const sceneAr = () => lang === "ar";

export const st = (en: string, ar: string) => (lang === "ar" ? ar : en);
