// Shared by the server layout and the client toggle. No "use client" here, so the
// layout can inline the script as a plain string.

/** Dark and light themes. The value lives on <html data-theme> and in localStorage. */
export type Theme = "dark" | "light";

export const THEME_KEY = "sb:theme";
export const DEFAULT_THEME: Theme = "dark";

/** Runs in <head> before paint, so the first frame already has the stored theme. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="light"&&t!=="dark")t="${DEFAULT_THEME}";document.documentElement.setAttribute("data-theme",t);}catch(e){}})();`;
