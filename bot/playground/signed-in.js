(() => {
  try {
    localStorage.removeItem("victor.userToken");
  } catch {
    // Storage can be blocked. Sign-in uses the session cookie.
  }

  function accountBase() {
    const parts = location.pathname.split("/").filter(Boolean);
    if (parts[0] === "playground") return "/v1/channels/account";
    return `/${parts[0]}/v1/channels/account`;
  }

  const root = document.createElement("div");
  root.id = "victor-account";
  const style = document.createElement("style");
  style.textContent = `
    #victor-account { position: fixed; z-index: 40; font: 13px/1.2 ui-sans-serif, system-ui, sans-serif; color: #ececec; }
    #victor-account-pill { display: inline-flex; align-items: center; gap: 8px; max-width: 320px; border: 1px solid #3a3a3a; background: #2a2a2a; color: inherit; border-radius: 999px; padding: 7px 12px; cursor: pointer; }
    #victor-account-pill:hover { border-color: #6a6a6a; }
    #victor-account [data-dot] { width: 8px; height: 8px; border-radius: 999px; background: #8a8a8a; flex: none; }
    #victor-account [data-dot][data-state="in"] { background: #3dd68c; }
    #victor-account [data-name] { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #victor-account-panel { position: absolute; top: calc(100% + 8px); left: 50%; transform: translateX(-50%); width: 240px; padding: 12px; border: 1px solid #3a3a3a; border-radius: 12px; background: #1c1c1c; box-shadow: 0 12px 40px rgba(0,0,0,.35); }
    #victor-account-panel[hidden] { display: none; }
    #victor-account-panel a { display: block; margin-top: 8px; padding: 8px 10px; border-radius: 8px; background: #ececec; color: #111; text-decoration: none; text-align: center; }
    #victor-account-panel a:first-child { margin-top: 0; }
    #victor-account-panel a[data-out] { background: transparent; color: #ececec; border: 1px solid #3a3a3a; }
  `;
  const pill = document.createElement("button");
  pill.id = "victor-account-pill";
  pill.type = "button";
  pill.setAttribute("aria-haspopup", "dialog");
  pill.setAttribute("aria-expanded", "false");
  const dot = document.createElement("span");
  dot.dataset.dot = "";
  dot.dataset.state = "out";
  const name = document.createElement("span");
  name.dataset.name = "";
  name.textContent = "Not signed in";
  pill.append(dot, name);
  const panel = document.createElement("div");
  panel.id = "victor-account-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Sign in");
  const base = accountBase();
  const google = document.createElement("a");
  google.href = `${base}/login?provider=google`;
  google.textContent = "Sign in with Google";
  const microsoft = document.createElement("a");
  microsoft.href = `${base}/login?provider=microsoft`;
  microsoft.textContent = "Sign in with Microsoft";
  const signOut = document.createElement("a");
  signOut.href = `${base}/logout`;
  signOut.dataset.out = "";
  signOut.textContent = "Sign out";
  signOut.hidden = true;
  panel.append(google, microsoft, signOut);
  root.append(style, pill, panel);

  function setOpen(open) {
    panel.hidden = !open;
    pill.setAttribute("aria-expanded", open ? "true" : "false");
  }

  pill.addEventListener("click", () => setOpen(panel.hidden));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });

  async function refresh() {
    try {
      const response = await fetch(`${base}/who`, { credentials: "include" });
      if (!response.ok) throw new Error("who");
      const body = await response.json();
      if (body && body.signInRequired === false) {
        root.hidden = true;
        return;
      }
      root.hidden = false;
      if (body && body.signedIn === true && typeof body.user === "string" && body.user !== "") {
        name.textContent = body.user;
        dot.dataset.state = "in";
        google.hidden = true;
        microsoft.hidden = true;
        signOut.hidden = false;
        return;
      }
    } catch {
      return;
    }
    root.hidden = false;
    name.textContent = "Not signed in";
    dot.dataset.state = "out";
    google.hidden = false;
    microsoft.hidden = false;
    signOut.hidden = true;
  }

  function place() {
    const description = document.querySelector(".pg-panel-empty__description");
    if (description) {
      const rect = description.getBoundingClientRect();
      root.style.top = `${rect.bottom + 14}px`;
      root.style.left = `${rect.left + rect.width / 2}px`;
      root.style.transform = "translateX(-50%)";
      return;
    }
    root.style.top = "12px";
    root.style.left = "168px";
    root.style.transform = "none";
  }

  function watch() {
    place();
    const observer = new MutationObserver(place);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", place);
  }

  root.hidden = true;

  function mount() {
    document.body.appendChild(root);
    watch();
    refresh();
  }

  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
})();

(() => {
  function resumeBase() {
    const parts = location.pathname.split("/").filter(Boolean);
    if (parts[0] === "playground") return "/v1/channels/resume";
    return `/${parts[0]}/v1/channels/resume`;
  }

  const root = document.createElement("div");
  root.id = "victor-resume";
  const style = document.createElement("style");
  style.textContent = `
    #victor-resume { display: flex; align-items: center; flex: none; font: 13px/1.2 ui-sans-serif, system-ui, sans-serif; color: #ececec; }
    #victor-resume button { border: 1px solid #3a3a3a; background: #2a2a2a; color: inherit; border-radius: 999px; padding: 5px 10px; cursor: pointer; }
    #victor-resume button:hover { border-color: #6a6a6a; }
    #victor-resume button:disabled { opacity: 0.6; cursor: progress; }
    #victor-resume button[data-bad="1"] { color: #ffb4b4; border-color: #6a3a3a; }
  `;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Upload";
  button.setAttribute("aria-label", "Upload resume");
  button.setAttribute("aria-live", "polite");
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".pdf,.docx,.txt,.md,.rtf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain";
  input.hidden = true;
  root.append(style, button, input);

  let resetTimer = 0;
  function showStatus(label, title, bad) {
    window.clearTimeout(resetTimer);
    button.textContent = label;
    if (title) button.title = title;
    else button.removeAttribute("title");
    if (bad) button.dataset.bad = "1";
    else delete button.dataset.bad;
    resetTimer = window.setTimeout(() => {
      button.textContent = "Upload";
      button.removeAttribute("title");
      delete button.dataset.bad;
    }, bad ? 6000 : 4000);
  }

  button.addEventListener("click", () => {
    window.clearTimeout(resetTimer);
    button.textContent = "Upload";
    button.removeAttribute("title");
    delete button.dataset.bad;
    input.click();
  });
  input.addEventListener("change", () => {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    if (file.size > 4_000_000) {
      showStatus("Too big", "That file is larger than 4 MB.", true);
      return;
    }
    button.disabled = true;
    button.textContent = "Reading";
    const reader = new FileReader();
    reader.onerror = () => {
      button.disabled = false;
      showStatus("Failed", "Could not read that file.", true);
    };
    reader.onload = async () => {
      try {
        const result = String(reader.result || "");
        const comma = result.indexOf(",");
        const data = comma >= 0 ? result.slice(comma + 1) : result;
        const response = await fetch(resumeBase() + "/upload", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ filename: file.name, data: data }),
        });
        const body = await response.json().catch(() => null);
        if (!response.ok) {
          const reason = body && body.error ? body.error : "Victor could not store that resume.";
          showStatus("Failed", reason, true);
          return;
        }
        const trimmed = body && body.trimmed ? "Victor kept the first part of a long file." : "";
        showStatus("Stored", trimmed, false);
      } catch {
        showStatus("Failed", "Victor could not store that resume.", true);
      } finally {
        button.disabled = false;
      }
    };
    reader.readAsDataURL(file);
  });

  function place() {
    const toolbar = document.querySelector(".pg-prompt-toolbar");
    if (!toolbar) return;
    const send = toolbar.querySelector("button");
    if (root.parentElement === toolbar && (!send || root.nextElementSibling === send)) return;
    if (send) toolbar.insertBefore(root, send);
    else toolbar.appendChild(root);
  }

  function mountResume() {
    place();
    const observer = new MutationObserver(place);
    observer.observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) mountResume();
  else document.addEventListener("DOMContentLoaded", mountResume);
})();

(() => {
  function browserBase() {
    const parts = location.pathname.split("/").filter(Boolean);
    if (parts[0] === "playground") return "/v1/channels/browser";
    return `/${parts[0]}/v1/channels/browser`;
  }

  const base = browserBase();
  const root = document.createElement("div");
  root.id = "victor-browser";
  root.hidden = true;
  const style = document.createElement("style");
  style.textContent = `
    #victor-browser { margin: 0 0 8px; border: 1px solid #3a3a3a; border-radius: 14px; background: #1c1c1c; color: #ececec; font: 13px/1.3 ui-sans-serif, system-ui, sans-serif; overflow: hidden; }
    #victor-browser-bar { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px; border: 0; background: transparent; color: inherit; text-align: left; cursor: pointer; }
    #victor-browser-mini { width: 112px; height: 64px; object-fit: cover; object-position: top; border-radius: 8px; background: #111; flex: none; }
    #victor-browser-copy { display: flex; flex-direction: column; min-width: 0; flex: 1; }
    #victor-browser-copy strong { font-size: 13px; }
    #victor-browser-host { color: #bdbdbd; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #victor-browser-toggle { flex: none; color: #d6d6d6; }
    #victor-browser-stage { border-top: 1px solid #333; }
    #victor-browser-stage[hidden] { display: none; }
    #victor-browser-page { display: block; width: 100%; max-height: 420px; object-fit: contain; object-position: top; background: #111; cursor: crosshair; }
    #victor-browser-keys { display: flex; gap: 8px; padding: 8px; }
    #victor-browser-keys input { flex: 1; padding: 8px 10px; border-radius: 8px; border: 1px solid #444; background: #111; color: inherit; }
    #victor-browser-keys button { padding: 8px 12px; border: 0; border-radius: 8px; background: #ececec; color: #111; cursor: pointer; }
    #victor-browser-note { margin: 0; padding: 0 8px 8px; color: #bdbdbd; }
  `;
  const bar = document.createElement("button");
  bar.id = "victor-browser-bar";
  bar.type = "button";
  bar.setAttribute("aria-expanded", "false");
  const mini = document.createElement("img");
  mini.id = "victor-browser-mini";
  mini.alt = "";
  const copy = document.createElement("span");
  copy.id = "victor-browser-copy";
  const title = document.createElement("strong");
  title.textContent = "Victor browser";
  const host = document.createElement("span");
  host.id = "victor-browser-host";
  host.textContent = "Waiting for the employer page";
  copy.append(title, host);
  const toggle = document.createElement("span");
  toggle.id = "victor-browser-toggle";
  toggle.textContent = "Expand";
  bar.append(mini, copy, toggle);
  const stage = document.createElement("div");
  stage.id = "victor-browser-stage";
  stage.hidden = true;
  const page = document.createElement("img");
  page.id = "victor-browser-page";
  page.alt = "Employer page";
  const form = document.createElement("form");
  form.id = "victor-browser-keys";
  const field = document.createElement("input");
  field.name = "text";
  field.autocomplete = "off";
  field.placeholder = "Type into the field you clicked";
  const send = document.createElement("button");
  send.type = "submit";
  send.textContent = "Type";
  form.append(field, send);
  const note = document.createElement("p");
  note.id = "victor-browser-note";
  note.textContent = "Passwords stay in this browser. When the account is open, reply continue.";
  stage.append(page, form, note);
  root.append(style, bar, stage);

  let open = false;
  let holding = false;
  let previousUrl = "";
  let misses = 0;

  function setOpen(next) {
    open = next;
    stage.hidden = !open;
    toggle.textContent = open ? "Minimize" : "Expand";
    bar.setAttribute("aria-expanded", open ? "true" : "false");
  }

  bar.addEventListener("click", () => setOpen(!open));

  page.addEventListener("click", (event) => {
    if (holding) return;
    const rect = page.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = (event.clientX - rect.left) * (page.naturalWidth / rect.width);
    const y = (event.clientY - rect.top) * (page.naturalHeight / rect.height);
    fetch(base + "/click", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ x, y }),
    }).then(() => refresh());
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = field.value;
    if (holding || text === "") return;
    field.value = "";
    fetch(base + "/type", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    }).then(() => refresh());
  });

  async function refresh() {
    try {
      const shot = await fetch(base + "/shot?t=" + Date.now(), { credentials: "include", cache: "no-store" });
      if (!shot.ok) {
        misses += 1;
        if (misses > 2) root.hidden = true;
        return;
      }
      misses = 0;
      root.hidden = false;
      const blob = await shot.blob();
      const url = URL.createObjectURL(blob);
      if (previousUrl !== "") URL.revokeObjectURL(previousUrl);
      previousUrl = url;
      mini.src = url;
      page.src = url;
      const status = await fetch(base + "/status", { credentials: "include", cache: "no-store" });
      if (status.ok) {
        const body = await status.json();
        holding = Boolean(body && body.paused);
        page.style.cursor = holding ? "default" : "crosshair";
        form.hidden = holding;
        note.textContent = holding
          ? "Finish the check in Victor's Chrome window, then reply continue."
          : "Passwords stay in this browser. When the account is open, reply continue.";
        if (body && typeof body.pageUrl === "string") {
          try {
            host.textContent = new URL(body.pageUrl).host;
          } catch {
            host.textContent = body.pageUrl;
          }
        }
      }
    } catch {
      misses += 1;
      if (misses > 2) root.hidden = true;
    }
  }

  function place() {
    const prompt = document.querySelector(".pg-prompt");
    if (!prompt || !prompt.parentElement) return;
    if (root.nextElementSibling === prompt) return;
    prompt.parentElement.insertBefore(root, prompt);
  }

  function mountBrowser() {
    place();
    const observer = new MutationObserver(place);
    observer.observe(document.body, { childList: true, subtree: true });
    refresh();
    window.setInterval(refresh, 1500);
  }

  if (document.body) mountBrowser();
  else document.addEventListener("DOMContentLoaded", mountBrowser);
})();
