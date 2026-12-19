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

  const articleToc = document.querySelector<HTMLElement>(".article-toc");

  if (articleToc) {
    const tocLinks = Array.from(
      articleToc.querySelectorAll<HTMLAnchorElement>("[data-toc-target]"),
    );
    const tocHeadings = tocLinks
      .map((link) => {
        const target = link.dataset.tocTarget;
        return target ? document.getElementById(target) : null;
      })
      .filter((heading): heading is HTMLElement => heading !== null);
    const tocItems = Array.from(
      articleToc.querySelectorAll<HTMLElement>(".article-toc-item"),
    );
    const tocNav = articleToc.querySelector<HTMLElement>(".article-toc-nav");

    if (tocHeadings.length > 0) {
      const keepTocLinkVisible = (link: HTMLAnchorElement) => {
        if (!tocNav || tocNav.scrollHeight <= tocNav.clientHeight) return;

        const linkRect = link.getBoundingClientRect();
        const navRect = tocNav.getBoundingClientRect();
        const padding = 20;

        if (linkRect.top < navRect.top + padding) {
          tocNav.scrollTop -= navRect.top + padding - linkRect.top;
        } else if (linkRect.bottom > navRect.bottom - padding) {
          tocNav.scrollTop += linkRect.bottom - (navRect.bottom - padding);
        }
      };

      const setActiveTocLink = (activeId: string) => {
        let activeLink: HTMLAnchorElement | null = null;

        for (const link of tocLinks) {
          const active = link.dataset.tocTarget === activeId;
          link.classList.toggle("is-active", active);
          if (active) {
            link.setAttribute("aria-current", "location");
            activeLink = link;
          } else {
            link.removeAttribute("aria-current");
          }
        }

        for (const item of tocItems) {
          const itemLink = item.querySelector<HTMLAnchorElement>(
            ":scope > .article-toc-link",
          );
          const containsActive = Boolean(
            activeLink && item.contains(activeLink),
          );
          item.classList.toggle(
            "is-context",
            Boolean(containsActive && itemLink !== activeLink),
          );
        }

        if (activeLink) keepTocLinkVisible(activeLink);
      };

      let currentActiveId = "";
      let tocClickLocked = false;
      let clickedTocHash: string | null = null;
      const updateActiveTocLink = () => {
        if (tocClickLocked) return;

        const threshold = Math.min(260, window.innerHeight * 0.3);
        let activeId = tocHeadings[0].id;

        for (const heading of tocHeadings) {
          if (heading.getBoundingClientRect().top <= threshold) {
            activeId = heading.id;
          } else {
            break;
          }
        }

        if (
          window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 4
        ) {
          activeId = tocHeadings[tocHeadings.length - 1].id;
        }

        if (activeId === currentActiveId) return;
        currentActiveId = activeId;
        setActiveTocLink(activeId);
      };

      let tocUpdateFrame = 0;
      const requestTocUpdate = () => {
        if (tocUpdateFrame) return;
        tocUpdateFrame = window.requestAnimationFrame(() => {
          tocUpdateFrame = 0;
          updateActiveTocLink();
        });
      };

      for (const link of tocLinks) {
        link.addEventListener("click", () => {
          const id = link.dataset.tocTarget;
          if (!id) return;
          const href = link.getAttribute("href");
          clickedTocHash = href !== window.location.hash ? href : null;
          tocClickLocked = true;
          currentActiveId = id;
          setActiveTocLink(id);
        });
      }

      const unlockTocLink = () => {
        tocClickLocked = false;
      };

      window.addEventListener("wheel", unlockTocLink, { passive: true });
      window.addEventListener("touchstart", unlockTocLink, {
        passive: true,
      });
      window.addEventListener("pointerdown", (event) => {
        const target = event.target;
        if (target instanceof Element && target.closest(".article-toc")) return;
        unlockTocLink();
      });
      window.addEventListener("keydown", (event) => {
        if (
          [
            "ArrowDown",
            "ArrowUp",
            "PageDown",
            "PageUp",
            "Home",
            "End",
            " ",
          ].includes(event.key)
        ) {
          unlockTocLink();
        }
      });
      window.addEventListener("scroll", requestTocUpdate, { passive: true });
      window.addEventListener("resize", () => {
        unlockTocLink();
        requestTocUpdate();
      });
      window.addEventListener("hashchange", () => {
        if (window.location.hash !== clickedTocHash) unlockTocLink();
        clickedTocHash = null;
        requestTocUpdate();
      });
      window.addEventListener("load", requestTocUpdate);
      updateActiveTocLink();
    }
  }
}

console.info(
  " 👋👋👋\n Grab the code here: https://github.com/lucapette/web/tree/main/main\n 👋👋👋",
);
