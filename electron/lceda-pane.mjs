import { WebContentsView } from "electron";

/** The JLCEDA Pro editor as a native view beside the chat, in its own login partition. */
const ALLOWED_HOSTS = /(^|\.)(lceda\.cn|jlc\.com)$/i;
const DEFAULT_URL = "https://pro.lceda.cn/editor";

export function createLcedaPane({ owner, shell, url = process.env.JLC_EDITOR_URL || DEFAULT_URL, partition = "persist:lceda" }) {
  let view = null;
  let host = null;
  let bounds = null;
  let visible = false;
  let loaded = false;

  function target() {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error(`Invalid JLCEDA editor address: ${url}`);
    }
    if (parsed.protocol !== "https:" || !ALLOWED_HOSTS.test(parsed.hostname)) {
      throw new Error(`Only https lceda.cn / jlc.com pages may be embedded: ${url}`);
    }
    return parsed.toString();
  }

  // Login arrives as window.open("https://pro.lceda.cn/login…"), then redirects through passport.jlc.com.
  // Sent to the system browser it would leave the pane logged out, so allowed hosts open as a popup on
  // the pane's own partition; the login page then closes itself and the editor re-reads the session.
  function opensInside(next) {
    try {
      const parsed = new URL(next);
      return parsed.protocol === "https:" && ALLOWED_HOSTS.test(parsed.hostname);
    } catch {
      return false;
    }
  }

  function guard(contents) {
    contents.setWindowOpenHandler(({ url: next }) => {
      if (opensInside(next)) {
        return {
          action: "allow",
          overrideBrowserWindowOptions: {
            width: 1200,
            height: 780,
            useContentSize: true,
            center: true,
            minWidth: 480,
            minHeight: 520,
            autoHideMenuBar: true,
            parent: owner() ?? undefined,
            webPreferences: { partition, contextIsolation: true, nodeIntegration: false, sandbox: true },
          },
        };
      }
      if (/^https?:\/\//i.test(next)) void shell.openExternal(next);
      return { action: "deny" };
    });
    contents.on("will-navigate", (event, next) => {
      if (opensInside(next)) return;
      event.preventDefault();
      if (/^https?:\/\//i.test(next)) void shell.openExternal(next);
    });
  }

  function ensure() {
    if (view) return view;
    view = new WebContentsView({
      webPreferences: { partition, contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    view.setBackgroundColor("#ffffff");
    view.setVisible(false);
    guard(view.webContents);
    view.webContents.on("did-create-window", (child) => guard(child.webContents));
    return view;
  }

  function place() {
    const win = owner();
    if (!win || !view) return;
    if (host !== win) {
      try {
        if (host) host.contentView.removeChildView(view);
      } catch {}
      win.contentView.addChildView(view);
      host = win;
    }
  }

  function clamp(rect) {
    const win = owner();
    if (!win) return null;
    const [w, h] = win.getContentSize();
    const x = Math.max(0, Math.round(Number(rect.x) || 0));
    const y = Math.max(0, Math.round(Number(rect.y) || 0));
    const width = Math.max(0, Math.min(Math.round(Number(rect.width) || 0), w - x));
    const height = Math.max(0, Math.min(Math.round(Number(rect.height) || 0), h - y));
    return width >= 2 && height >= 2 ? { x, y, width, height } : null;
  }

  return {
    show(input = {}) {
      const win = owner();
      if (!win || win.isDestroyed()) return { shown: false };
      const next = input.bounds ? clamp(input.bounds) : null;
      visible = input.visible !== false && next !== null;
      bounds = next;
      if (!visible) {
        view?.setVisible(false);
        return { shown: false };
      }
      const pane = ensure();
      place();
      if (!loaded) {
        loaded = true;
        void pane.webContents.loadURL(target());
      }
      pane.setBounds(bounds);
      pane.setVisible(true);
      return { shown: true, bounds };
    },
    hide() {
      visible = false;
      view?.setVisible(false);
      return { shown: false };
    },
    reload() {
      if (view && !view.webContents.isDestroyed()) view.webContents.reload();
      return { reloaded: Boolean(view) };
    },
    close() {
      visible = false;
      try {
        if (view && !view.webContents.isDestroyed()) view.webContents.close();
      } catch {}
      try {
        if (host && view) host.contentView.removeChildView(view);
      } catch {}
      view = null;
      host = null;
      loaded = false;
    },
  };
}
