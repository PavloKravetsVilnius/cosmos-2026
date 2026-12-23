import { loadTheme, saveTheme } from "../state.js";

const root = document.documentElement;
const picker = document.querySelector("#theme-select");
const themeColor = document.querySelector('meta[name="theme-color"]');

const THEMES = {
  dark: { color: "#080d1a", label: "Cosmic night" },
  light: { color: "#f4f6fc", label: "Daylight" },
  summer: { color: "#f4fbff", label: "Summer" },
  autumn: { color: "#171116", label: "Autumn" },
  winter: { color: "#0b182c", label: "Winter" },
  spring: { color: "#f2faf5", label: "Spring" },
  halloween: { color: "#130d20", label: "Halloween" },
  christmas: { color: "#0d1d1b", label: "Christmas" }
};

function applyTheme(theme) {
  const selectedTheme = Object.prototype.hasOwnProperty.call(THEMES, theme) ? theme : "dark";
  root.dataset.theme = selectedTheme;
  if (picker) picker.value = selectedTheme;
  if (themeColor) themeColor.setAttribute("content", THEMES[selectedTheme].color);
  root.dataset.themeLabel = THEMES[selectedTheme].label;
}

applyTheme(loadTheme());

picker?.addEventListener("change", () => {
  const selectedTheme = picker.value;
  applyTheme(selectedTheme);
  saveTheme(selectedTheme);
});
