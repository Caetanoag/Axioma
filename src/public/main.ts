import "./shared/page-guard";
import "./shared/action-menu";
import "./auth.register";
import "./auth.login";
import "./dashboard";
import "./account";
import "./editor";
import "./invite";
import { bindThemeControl } from "./shared/theme";

const themeControl = document.querySelector<HTMLSelectElement>("#theme-select");
if (themeControl) {
	bindThemeControl(
		themeControl,
		document.documentElement,
		() => window.localStorage,
	);
}
