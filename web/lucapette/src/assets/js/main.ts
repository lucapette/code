document.querySelectorAll("pre[class*='language-']").forEach((pre) => {
  const htmlPre = pre as HTMLElement;
  htmlPre.classList.add("line-numbers");

  const code = htmlPre.querySelector("code");
  if (!code) return;
  const lines = code.textContent.split("\n");
  const lineNumbersWrapper = document.createElement("span");
  lineNumbersWrapper.className = "line-numbers-rows";
  lineNumbersWrapper.setAttribute("aria-hidden", "true");

  lines.forEach(() => {
    const span = document.createElement("span");
    lineNumbersWrapper.appendChild(span);
  });

  code.appendChild(lineNumbersWrapper);

  const copyButton = document.createElement("button");
  copyButton.className = "copy-code";
  copyButton.type = "button";
  copyButton.textContent = "copy";

  function copyingDone() {
    copyButton.textContent = "copied!";
    setTimeout(() => {
      copyButton.textContent = "copy";
    }, 2000);
  }

  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code.textContent || "");
      copyingDone();
    } catch (error) {
      console.error("Failed to copy:", error);
    }
  });

  htmlPre.style.position = "relative";
  htmlPre.appendChild(copyButton);
});

const themeToggle = document.getElementById("theme-toggle");

if (themeToggle) {
  const syncThemeLabel = (theme = document.documentElement.dataset.theme) => {
    themeToggle.setAttribute(
      "aria-label",
      theme === "dark" ? "Switch to light theme" : "Switch to dark theme",
    );
  };

  syncThemeLabel();

  document.addEventListener("themechange", (event) => {
    syncThemeLabel((event as CustomEvent<{ theme: string }>).detail.theme);
  });

  themeToggle.addEventListener("click", () => {
    const next =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    (
      window as Window & {
        __setTheme?: (theme: "light" | "dark") => void;
      }
    ).__setTheme?.(next);
  });
}

const mobileMenuToggle = document.getElementById("mobile-menu-toggle");
const navMenu = document.getElementById("nav-menu");

if (mobileMenuToggle && navMenu) {
  const closeMenu = () => {
    navMenu.classList.remove("is-open");
    mobileMenuToggle.setAttribute("aria-expanded", "false");
  };

  mobileMenuToggle.addEventListener("click", function () {
    const isOpen = navMenu.classList.contains("is-open");
    navMenu.classList.toggle("is-open");
    mobileMenuToggle.setAttribute("aria-expanded", String(!isOpen));
  });

  navMenu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeMenu);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });

  document.addEventListener("click", (event) => {
    const target = event.target as Node;
    if (!navMenu.contains(target) && !mobileMenuToggle.contains(target)) {
      closeMenu();
    }
  });
}

document.querySelectorAll("[data-print-recipe]").forEach((button) => {
  button.addEventListener("click", () => window.print());
});

const articleContent = document.querySelector<HTMLElement>(".article .content");

if (articleContent) {
  const progress = document.createElement("div");
  progress.className = "reading-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.appendChild(progress);

  const updateProgress = () => {
    const rect = articleContent.getBoundingClientRect();
    const start = rect.top + window.scrollY;
    const end = start + articleContent.offsetHeight - window.innerHeight;
    const ratio =
      end > start
        ? Math.min(Math.max((window.scrollY - start) / (end - start), 0), 1)
        : 0;
    progress.style.transform = `scaleX(${ratio})`;
  };

  updateProgress();
  window.addEventListener("scroll", updateProgress, { passive: true });
  window.addEventListener("resize", updateProgress);
}

console.info(
  " 👋👋👋\n Grab the code here: https://github.com/lucapette/web/tree/main/main\n 👋👋👋",
);
