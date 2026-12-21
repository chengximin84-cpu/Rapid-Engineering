import { execFile, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";

const WIN_POLL_MS = 500;
const WIN_BURST_POLL_MS = 200;
const WIN_BURST_DURATION_MS = 8_000;
const CLI_POLL_MS = 3_000;
const MODE_POLL_MS = 15_000;
const CLI_TIMEOUT_MS = 4_000;
const HELPER_CMD_TIMEOUT_MS = 4_000;

/** Standalone .NET 4.x C# Win32 helper compiled ONCE via built-in csc.exe into %TEMP%: ~40ms boot, ~1ms per command. */
const WIN32_HELPER_CS = `
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

public static class LcedaWin32Program {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [StructLayout(LayoutKind.Sequential)]
  public struct RECT {
    public int Left;
    public int Top;
    public int Right;
    public int Bottom;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct POINT {
    public int X;
    public int Y;
  }

  private class SavedWindow {
    public long Style;
    public long ExStyle;
    public long Owner;
    public long Parent;
    public long OwnerTarget;
    public long DockedStyle;
    public long DockedExStyle;
    public RECT Rect;
    public RECT ExpectedRect;
    public int MinWidth;
    public int MinHeight;
    public bool HasClipRgn;
    public int ClipWidth;
    public int ClipHeight;
    public bool ExpectedVisible;
    public bool WasMaximized;
    public bool IsChildMode;
  }

  private static readonly object Sync = new object();
  private static readonly Dictionary<long, SavedWindow> Saved = new Dictionary<long, SavedWindow>();
  private static Timer LockTimer = null;

  private static void EnsureLockTimerLocked() {
    if (Saved.Count > 0 && LockTimer == null) {
      LockTimer = new Timer(EnforceDockedRects, null, 50, 50);
    } else if (Saved.Count == 0 && LockTimer != null) {
      LockTimer.Dispose();
      LockTimer = null;
    }
  }

  private static void ClearClip(IntPtr hWnd, SavedWindow sw) {
    if (sw != null && sw.HasClipRgn) {
      SetWindowRgn(hWnd, IntPtr.Zero, false);
      sw.HasClipRgn = false;
      sw.ClipWidth = 0;
      sw.ClipHeight = 0;
    }
  }

  // Clips overflow when JLCEDA's WM_GETMINMAXINFO refuses to shrink below its built-in minWidth/minHeight.
  private static void ApplyClipIfOverflow(IntPtr hWnd, int expWidth, int expHeight, SavedWindow sw) {
    if (sw == null) return;
    RECT actual;
    if (!GetWindowRect(hWnd, out actual)) return;
    int actW = actual.Right - actual.Left;
    int actH = actual.Bottom - actual.Top;
    sw.MinWidth = actW > expWidth ? actW : 0;
    sw.MinHeight = actH > expHeight ? actH : 0;
    if (actW > expWidth || actH > expHeight) {
      if (!sw.HasClipRgn || sw.ClipWidth != expWidth || sw.ClipHeight != expHeight) {
        IntPtr rgn = CreateRectRgn(0, 0, expWidth, expHeight);
        if (rgn != IntPtr.Zero) {
          if (SetWindowRgn(hWnd, rgn, true) == 0) {
            DeleteObject(rgn);
          } else {
            sw.HasClipRgn = true;
            sw.ClipWidth = expWidth;
            sw.ClipHeight = expHeight;
          }
        }
      }
    } else if (sw.HasClipRgn) {
      SetWindowRgn(hWnd, IntPtr.Zero, true);
      sw.HasClipRgn = false;
      sw.ClipWidth = 0;
      sw.ClipHeight = 0;
    }
  }

  // Prevents dragging/resizing JLCEDA's own titlebar or CLI show/focus calls from detaching it from the panel rect.
  private static void EnforceDockedRects(object state) {
    lock (Sync) {
      if (Saved.Count == 0) return;
      List<long> dead = null;
      foreach (var kv in Saved) {
        long id = kv.Key;
        SavedWindow sw = kv.Value;
        if (!sw.ExpectedVisible || sw.IsChildMode) continue;
        IntPtr hWnd = new IntPtr(id);
        if (!IsWindow(hWnd)) {
          if (dead == null) dead = new List<long>();
          dead.Add(id);
          continue;
        }
        if (IsIconic(hWnd) || !IsWindowVisible(hWnd)) continue;

        bool styleReset = false;
        if (sw.OwnerTarget != 0 && GetLongPtr(hWnd, GWLP_HWNDPARENT) != sw.OwnerTarget) {
          SetLongPtr(hWnd, GWLP_HWNDPARENT, sw.OwnerTarget);
          styleReset = true;
        }
        long curEx = GetLongPtr(hWnd, GWL_EXSTYLE);
        if ((curEx & WS_EX_TOOLWINDOW) == 0 && sw.DockedExStyle != 0) {
          SetLongPtr(hWnd, GWL_STYLE, sw.DockedStyle);
          SetLongPtr(hWnd, GWL_EXSTYLE, sw.DockedExStyle);
          SetCornerPreference(hWnd, DWMWCP_DONOTROUND);
          styleReset = true;
        }

        RECT cur;
        if (!GetWindowRect(hWnd, out cur)) continue;
        RECT exp = sw.ExpectedRect;
        int expW = Math.Max(120, exp.Right - exp.Left);
        int expH = Math.Max(120, exp.Bottom - exp.Top);
        int curW = cur.Right - cur.Left;
        int curH = cur.Bottom - cur.Top;
        int targetW = Math.Max(expW, sw.MinWidth);
        int targetH = Math.Max(expH, sw.MinHeight);
        if (styleReset || cur.Left != exp.Left || cur.Top != exp.Top || curW != targetW || curH != targetH) {
          uint flags = SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW | (styleReset ? SWP_FRAMECHANGED : 0);
          SetWindowPos(hWnd, IntPtr.Zero, exp.Left, exp.Top, expW, expH, flags);
          ApplyClipIfOverflow(hWnd, expW, expH, sw);
        } else if ((curW > expW || curH > expH) && (!sw.HasClipRgn || sw.ClipWidth != expW || sw.ClipHeight != expH)) {
          ApplyClipIfOverflow(hWnd, expW, expH, sw);
        }
      }
      if (dead != null) {
        foreach (long id in dead) Saved.Remove(id);
        EnsureLockTimerLocked();
      }
    }
  }

  private const int GWL_STYLE = -16;
  private const int GWL_EXSTYLE = -20;
  private const int GWLP_HWNDPARENT = -8;
  private const uint GW_OWNER = 4;

  private const long WS_CAPTION = 0x00C00000L;
  private const long WS_THICKFRAME = 0x00040000L;
  private const long WS_MINIMIZEBOX = 0x00020000L;
  private const long WS_MAXIMIZEBOX = 0x00010000L;
  private const long WS_SYSMENU = 0x00080000L;
  private const long WS_CHILD = 0x40000000L;
  private const long WS_POPUP = 0x80000000L;

  private const long WS_EX_TOOLWINDOW = 0x00000080L;
  private const long WS_EX_APPWINDOW = 0x00040000L;

  private const uint SWP_NOZORDER = 0x0004;
  private const uint SWP_NOACTIVATE = 0x0010;
  private const uint SWP_FRAMECHANGED = 0x0020;
  private const uint SWP_SHOWWINDOW = 0x0040;

  private const int SW_HIDE = 0;
  private const int SW_MAXIMIZE = 3;
  private const int SW_SHOWNOACTIVATE = 4;
  private const int SW_SHOWMINNOACTIVE = 7;
  private const int SW_RESTORE = 9;

  private const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
  private const int DWMWCP_DEFAULT = 0;
  private const int DWMWCP_DONOTROUND = 1;

  private const uint RDW_INVALIDATE = 0x0001;
  private const uint RDW_ALLCHILDREN = 0x0080;
  private const uint RDW_UPDATENOW = 0x0100;

  private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

  [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] private static extern bool IsZoomed(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int maxCount);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int maxCount);
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);
  [DllImport("user32.dll")] private static extern IntPtr GetParent(IntPtr hWnd);
  [DllImport("user32.dll")] private static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);
  [DllImport("user32.dll")] private static extern bool ScreenToClient(IntPtr hWnd, ref POINT lpPoint);
  [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll", SetLastError = true)] private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] private static extern bool RedrawWindow(IntPtr hWnd, IntPtr lprcUpdate, IntPtr hrgnUpdate, uint flags);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] private static extern IntPtr GetWindowLongPtr64(IntPtr hWnd, int nIndex);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW", SetLastError = true)] private static extern IntPtr SetWindowLongPtr64(IntPtr hWnd, int nIndex, IntPtr dwNewLong);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] private static extern int GetWindowLong32(IntPtr hWnd, int nIndex);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongW", SetLastError = true)] private static extern int SetWindowLong32(IntPtr hWnd, int nIndex, int dwNewLong);
  [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);
  [DllImport("user32.dll")] private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);
  [DllImport("shcore.dll")] private static extern int SetProcessDpiAwareness(int awareness);
  [DllImport("user32.dll")] private static extern bool SetProcessDPIAware();
  [DllImport("gdi32.dll")] private static extern IntPtr CreateRectRgn(int left, int top, int right, int bottom);
  [DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr obj);
  [DllImport("user32.dll")] private static extern int SetWindowRgn(IntPtr hWnd, IntPtr hRgn, bool redraw);
  [DllImport("kernel32.dll", SetLastError = true)] private static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll", SetLastError = true)] private static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] private static extern bool QueryFullProcessImageName(IntPtr hProcess, uint flags, StringBuilder exeName, ref uint size);

  private static void EnableDpiAwareness() {
    // Match Electron screen.dipToScreenRect physical pixels 1:1 on 125%/150%/mixed-DPI displays.
    try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch {}
    try { if (SetProcessDpiAwareness(2) == 0) return; } catch {}
    try { SetProcessDPIAware(); } catch {}
  }

  private static long GetLongPtr(IntPtr hWnd, int idx) {
    return IntPtr.Size == 8 ? GetWindowLongPtr64(hWnd, idx).ToInt64() : (long)GetWindowLong32(hWnd, idx);
  }

  private static long SetLongPtr(IntPtr hWnd, int idx, long value) {
    return IntPtr.Size == 8
      ? SetWindowLongPtr64(hWnd, idx, new IntPtr(value)).ToInt64()
      : (long)SetWindowLong32(hWnd, idx, (int)value);
  }

  // Only adjust Win11 corner preference: never set DWMNCRP_DISABLED on Chromium GPU windows (triggers DWM black-frame reset).
  private static void SetCornerPreference(IntPtr hWnd, int cornerPref) {
    try {
      int c = cornerPref;
      DwmSetWindowAttribute(hWnd, DWMWA_WINDOW_CORNER_PREFERENCE, ref c, sizeof(int));
    } catch {}
  }

  private static string ProcessBaseName(uint pid) {
    IntPtr hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
    if (hProc == IntPtr.Zero) return "";
    try {
      var sb = new StringBuilder(512);
      uint size = (uint)sb.Capacity;
      if (!QueryFullProcessImageName(hProc, 0, sb, ref size)) return "";
      string full = sb.ToString();
      int slash = full.LastIndexOf('\\\\');
      string file = slash >= 0 ? full.Substring(slash + 1) : full;
      if (file.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) {
        file = file.Substring(0, file.Length - 4);
      }
      return file;
    } finally {
      CloseHandle(hProc);
    }
  }

  private static bool IsLcedaProcessName(string procName) {
    if (string.IsNullOrEmpty(procName)) return false;
    return procName.IndexOf("lceda", StringComparison.OrdinalIgnoreCase) >= 0 ||
           procName.IndexOf("jlceda", StringComparison.OrdinalIgnoreCase) >= 0 ||
           procName.IndexOf("jlc-eda", StringComparison.OrdinalIgnoreCase) >= 0 ||
           procName.IndexOf("easyeda", StringComparison.OrdinalIgnoreCase) >= 0;
  }

  private static bool IsLcedaWindowTitle(string title) {
    if (string.IsNullOrEmpty(title)) return false;
    return title.IndexOf("嘉立创EDA", StringComparison.OrdinalIgnoreCase) >= 0 ||
           title.IndexOf("嘉立创 EDA", StringComparison.OrdinalIgnoreCase) >= 0 ||
           title.IndexOf("JLCEDA", StringComparison.OrdinalIgnoreCase) >= 0 ||
           title.IndexOf("EasyEDA", StringComparison.OrdinalIgnoreCase) >= 0;
  }

  private static List<Dictionary<string, object>> ListClientWindows(long dockedHwnd) {
    var result = new List<Dictionary<string, object>>();
    var pidCache = new Dictionary<uint, string>();

    EnumWindows((hWnd, lParam) => {
      long id = hWnd.ToInt64();
      bool isTracked;
      lock (Sync) { isTracked = (id == dockedHwnd) || Saved.ContainsKey(id); }
      bool visible = IsWindowVisible(hWnd);
      if (!visible && !isTracked) return true;

      IntPtr owner = GetWindow(hWnd, GW_OWNER);
      if (owner != IntPtr.Zero && !isTracked) return true;

      var clsSb = new StringBuilder(256);
      GetClassName(hWnd, clsSb, clsSb.Capacity);
      string cls = clsSb.ToString();
      if (cls == "Chrome_MessageWindow" || cls == "IME" || cls == "MSCTFIME UI") return true;

      var titleSb = new StringBuilder(512);
      GetWindowText(hWnd, titleSb, titleSb.Capacity);
      string title = titleSb.ToString().Trim();
      if (string.IsNullOrEmpty(title) && !isTracked) return true;

      uint pid;
      GetWindowThreadProcessId(hWnd, out pid);
      string procName;
      if (!pidCache.TryGetValue(pid, out procName)) {
        procName = ProcessBaseName(pid);
        pidCache[pid] = procName;
      }

      bool procMatched = IsLcedaProcessName(procName);
      bool titleMatched = (cls == "Chrome_WidgetWin_1") && IsLcedaWindowTitle(title);
      if (!procMatched && !titleMatched && !isTracked) return true;
      // Avoid matching browsers/editors whose page title merely mentions JLCEDA unless the process is unknown (elevated UIPI) or lceda.
      if (!procMatched && !string.IsNullOrEmpty(procName) && !isTracked) {
        if (procName.Equals("chrome", StringComparison.OrdinalIgnoreCase) ||
            procName.Equals("msedge", StringComparison.OrdinalIgnoreCase) ||
            procName.Equals("firefox", StringComparison.OrdinalIgnoreCase) ||
            procName.Equals("electron", StringComparison.OrdinalIgnoreCase) ||
            procName.IndexOf("rapid-engineering", StringComparison.OrdinalIgnoreCase) >= 0 ||
            procName.IndexOf("极速工程", StringComparison.OrdinalIgnoreCase) >= 0) {
          return true;
        }
      }

      RECT rect;
      GetWindowRect(hWnd, out rect);
      int w = rect.Right - rect.Left;
      int h = rect.Bottom - rect.Top;
      if ((w < 120 || h < 80) && !IsIconic(hWnd) && !isTracked) return true;

      bool elevated = string.IsNullOrEmpty(procName) && titleMatched;

      result.Add(new Dictionary<string, object> {
        { "hwnd", id.ToString() },
        { "pid", (int)pid },
        { "processName", procName },
        { "className", cls },
        { "title", title },
        { "visible", visible },
        { "minimized", IsIconic(hWnd) },
        { "elevated", elevated },
        { "rect", new Dictionary<string, int> { { "x", rect.Left }, { "y", rect.Top }, { "width", w }, { "height", h } } }
      });
      return true;
    }, IntPtr.Zero);

    return result;
  }

  private static Dictionary<string, object> Dock(long hwndVal, long ownerVal, int x, int y, int width, int height, bool useChildMode) {
    lock (Sync) {
      IntPtr hWnd = new IntPtr(hwndVal);
      IntPtr owner = new IntPtr(ownerVal);
      if (!IsWindow(hWnd)) {
        return new Dictionary<string, object> { { "ok", false }, { "error", "Target window closed" } };
      }
      if (!IsWindow(owner)) {
        return new Dictionary<string, object> { { "ok", false }, { "error", "Invalid owner handle" } };
      }

      bool wasFresh = !Saved.ContainsKey(hwndVal);
      if (wasFresh) {
        bool wasMax = IsZoomed(hWnd);
        if (IsIconic(hWnd) || wasMax) {
          ShowWindow(hWnd, SW_RESTORE);
        }
        RECT origRect;
        GetWindowRect(hWnd, out origRect);
        Saved[hwndVal] = new SavedWindow {
          Style = GetLongPtr(hWnd, GWL_STYLE),
          ExStyle = GetLongPtr(hWnd, GWL_EXSTYLE),
          Owner = GetLongPtr(hWnd, GWLP_HWNDPARENT),
          Parent = GetParent(hWnd).ToInt64(),
          Rect = origRect,
          ExpectedRect = new RECT { Left = x, Top = y, Right = x + width, Bottom = y + height },
          ExpectedVisible = true,
          WasMaximized = wasMax,
          IsChildMode = false
        };
      } else if (IsIconic(hWnd) || IsZoomed(hWnd)) {
        ShowWindow(hWnd, SW_RESTORE);
      }

      var saved = Saved[hwndVal];
      saved.ExpectedRect = new RECT { Left = x, Top = y, Right = x + width, Bottom = y + height };
      saved.ExpectedVisible = true;
      bool childApplied = false;

      if (useChildMode) {
        try {
          long childStyle = (saved.Style & ~(WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU | WS_POPUP)) | WS_CHILD;
          SetLongPtr(hWnd, GWL_STYLE, childStyle);
          if (SetParent(hWnd, owner) != IntPtr.Zero) {
            POINT pt = new POINT { X = x, Y = y };
            ScreenToClient(owner, ref pt);
            SetWindowPos(hWnd, IntPtr.Zero, pt.X, pt.Y, width, height, SWP_FRAMECHANGED | SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW);
            saved.IsChildMode = true;
            childApplied = true;
          }
        } catch {
          childApplied = false;
        }
      }

      if (!childApplied) {
        long nextStyle = saved.Style & ~(WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU);
        long nextExStyle = (saved.ExStyle | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW;
        saved.OwnerTarget = ownerVal;
        saved.DockedStyle = nextStyle;
        saved.DockedExStyle = nextExStyle;
        if (wasFresh) {
          // Windows Shell only removes the taskbar button reliably when WS_EX_TOOLWINDOW is applied while hidden.
          ShowWindow(hWnd, SW_HIDE);
        }
        SetLongPtr(hWnd, GWLP_HWNDPARENT, ownerVal);
        SetLongPtr(hWnd, GWL_STYLE, nextStyle);
        SetLongPtr(hWnd, GWL_EXSTYLE, nextExStyle);
        SetCornerPreference(hWnd, DWMWCP_DONOTROUND);
        // Omit SWP_NOZORDER so a previously-behind JLCEDA window surfaces immediately above our owned main window without stealing focus.
        bool moved = SetWindowPos(hWnd, IntPtr.Zero, x, y, width, height, SWP_FRAMECHANGED | SWP_NOACTIVATE | SWP_SHOWWINDOW);
        int moveErr = moved ? 0 : Marshal.GetLastWin32Error();
        if (!moved && moveErr == 5) {
          if (wasFresh) Saved.Remove(hwndVal);
          return new Dictionary<string, object> {
            { "ok", false },
            { "code", "ELEVATION_MISMATCH" },
            { "error", "检测到嘉立创 EDA 正以管理员权限运行，Windows 安全策略禁止普通权限窗口停靠它。请以普通权限重启嘉立创 EDA 后重试。" }
          };
        }
        ApplyClipIfOverflow(hWnd, width, height, saved);
        RedrawWindow(hWnd, IntPtr.Zero, IntPtr.Zero, RDW_INVALIDATE | RDW_ALLCHILDREN | RDW_UPDATENOW);
        saved.IsChildMode = false;
      }

      EnsureLockTimerLocked();
      return new Dictionary<string, object> {
        { "ok", true },
        { "hwnd", hwndVal.ToString() },
        { "mode", childApplied ? "s1" : "s2" }
      };
    }
  }

  private static Dictionary<string, object> Follow(long hwndVal, long ownerVal, int x, int y, int width, int height, bool visible) {
    lock (Sync) {
      IntPtr hWnd = new IntPtr(hwndVal);
      if (!IsWindow(hWnd)) {
        Saved.Remove(hwndVal);
        EnsureLockTimerLocked();
        return new Dictionary<string, object> { { "ok", false }, { "gone", true }, { "error", "Target window closed" } };
      }
      SavedWindow saved;
      if (Saved.TryGetValue(hwndVal, out saved)) {
        saved.ExpectedVisible = visible;
        if (visible) {
          saved.ExpectedRect = new RECT { Left = x, Top = y, Right = x + width, Bottom = y + height };
        }
      }
      if (!visible) {
        ShowWindow(hWnd, SW_HIDE);
        return new Dictionary<string, object> { { "ok", true }, { "hidden", true } };
      }
      if (saved != null && saved.IsChildMode && ownerVal != 0) {
        POINT pt = new POINT { X = x, Y = y };
        ScreenToClient(new IntPtr(ownerVal), ref pt);
        SetWindowPos(hWnd, IntPtr.Zero, pt.X, pt.Y, width, height, SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW);
      } else {
        if (saved != null && ownerVal != 0 && GetLongPtr(hWnd, GWLP_HWNDPARENT) != ownerVal) {
          saved.OwnerTarget = ownerVal;
          SetLongPtr(hWnd, GWLP_HWNDPARENT, ownerVal);
          if (saved.DockedStyle != 0) SetLongPtr(hWnd, GWL_STYLE, saved.DockedStyle);
          if (saved.DockedExStyle != 0) SetLongPtr(hWnd, GWL_EXSTYLE, saved.DockedExStyle);
          SetCornerPreference(hWnd, DWMWCP_DONOTROUND);
        }
        bool wasHidden = !IsWindowVisible(hWnd);
        if (wasHidden) {
          ShowWindow(hWnd, SW_SHOWNOACTIVATE);
        }
        uint followFlags = SWP_NOACTIVATE | SWP_SHOWWINDOW | (wasHidden ? 0 : SWP_NOZORDER);
        SetWindowPos(hWnd, IntPtr.Zero, x, y, width, height, followFlags);
        ApplyClipIfOverflow(hWnd, width, height, saved);
      }
      return new Dictionary<string, object> { { "ok", true } };
    }
  }

  private static Dictionary<string, object> Undock(long hwndVal, bool minimize) {
    lock (Sync) {
      SavedWindow saved;
      if (!Saved.TryGetValue(hwndVal, out saved)) {
        return new Dictionary<string, object> { { "ok", true }, { "restored", false } };
      }
      Saved.Remove(hwndVal);
      EnsureLockTimerLocked();
      IntPtr hWnd = new IntPtr(hwndVal);
      if (!IsWindow(hWnd)) {
        return new Dictionary<string, object> { { "ok", true }, { "restored", false } };
      }
      // Windows Shell only re-adds the taskbar icon reliably when WS_EX_TOOLWINDOW / GWLP_HWNDPARENT are cleared while hidden.
      ClearClip(hWnd, saved);
      ShowWindow(hWnd, SW_HIDE);
      if (saved.IsChildMode) {
        SetParent(hWnd, IntPtr.Zero);
      }
      SetLongPtr(hWnd, GWLP_HWNDPARENT, saved.Owner);
      SetLongPtr(hWnd, GWL_STYLE, saved.Style);
      SetLongPtr(hWnd, GWL_EXSTYLE, saved.ExStyle);
      SetCornerPreference(hWnd, DWMWCP_DEFAULT);
      int w = Math.Max(400, saved.Rect.Right - saved.Rect.Left);
      int h = Math.Max(300, saved.Rect.Bottom - saved.Rect.Top);
      if (minimize) {
        SetWindowPos(hWnd, IntPtr.Zero, saved.Rect.Left, saved.Rect.Top, w, h, SWP_FRAMECHANGED | SWP_NOZORDER | SWP_NOACTIVATE);
        ShowWindow(hWnd, SW_SHOWMINNOACTIVE);
      } else {
        SetWindowPos(hWnd, IntPtr.Zero, saved.Rect.Left, saved.Rect.Top, w, h, SWP_FRAMECHANGED | SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW);
        if (saved.WasMaximized) {
          ShowWindow(hWnd, SW_MAXIMIZE);
        }
        RedrawWindow(hWnd, IntPtr.Zero, IntPtr.Zero, RDW_INVALIDATE | RDW_ALLCHILDREN | RDW_UPDATENOW);
      }
      return new Dictionary<string, object> { { "ok", true }, { "restored", true }, { "minimized", minimize } };
    }
  }

  private static Dictionary<string, object> UndockAll() {
    lock (Sync) {
      var ids = new List<long>(Saved.Keys);
      int count = 0;
      foreach (long id in ids) {
        var res = Undock(id, false);
        if (res.ContainsKey("restored") && (bool)res["restored"]) count++;
      }
      EnsureLockTimerLocked();
      return new Dictionary<string, object> { { "ok", true }, { "restoredCount", count } };
    }
  }

  private static long AsLong(Dictionary<string, object> d, string key) {
    object v;
    if (!d.TryGetValue(key, out v) || v == null) return 0L;
    long parsed;
    return long.TryParse(v.ToString(), out parsed) ? parsed : 0L;
  }

  private static int AsInt(Dictionary<string, object> d, string key) {
    return (int)AsLong(d, key);
  }

  private static bool AsBool(Dictionary<string, object> d, string key) {
    object v;
    if (!d.TryGetValue(key, out v) || v == null) return false;
    bool b;
    return bool.TryParse(v.ToString(), out b) && b;
  }

  public static void Main(string[] args) {
    EnableDpiAwareness();
    Console.InputEncoding = new UTF8Encoding(false);
    Console.OutputEncoding = new UTF8Encoding(false);
    var json = new JavaScriptSerializer { MaxJsonLength = 8 * 1024 * 1024 };

    Console.Out.WriteLine("{\\"ready\\":true}");
    Console.Out.Flush();

    string line;
    while ((line = Console.In.ReadLine()) != null) {
      if (string.IsNullOrWhiteSpace(line)) continue;
      object id = null;
      try {
        var req = json.Deserialize<Dictionary<string, object>>(line);
        if (req == null) continue;
        req.TryGetValue("id", out id);
        string cmd = req.ContainsKey("cmd") && req["cmd"] != null ? req["cmd"].ToString() : "";
        object data;
        switch (cmd) {
          case "list":
            data = ListClientWindows(AsLong(req, "dockedHwnd"));
            break;
          case "dock":
            data = Dock(AsLong(req, "hwnd"), AsLong(req, "ownerHwnd"), AsInt(req, "x"), AsInt(req, "y"), AsInt(req, "width"), AsInt(req, "height"), AsBool(req, "useChildMode"));
            break;
          case "follow":
            data = Follow(AsLong(req, "hwnd"), AsLong(req, "ownerHwnd"), AsInt(req, "x"), AsInt(req, "y"), AsInt(req, "width"), AsInt(req, "height"), AsBool(req, "visible"));
            break;
          case "undock":
            data = Undock(AsLong(req, "hwnd"), AsBool(req, "minimize"));
            break;
          case "undockAll":
            data = UndockAll();
            break;
          default:
            throw new Exception("Unknown command: " + cmd);
        }
        Console.Out.WriteLine(json.Serialize(new Dictionary<string, object> {
          { "id", id }, { "ok", true }, { "value", data }
        }));
        Console.Out.Flush();
      } catch (Exception ex) {
        Console.Out.WriteLine(json.Serialize(new Dictionary<string, object> {
          { "id", id }, { "ok", false }, { "error", ex.Message }
        }));
        Console.Out.Flush();
      }
    }
    UndockAll();
  }
}
`;

const HELPER_EXE_HASH = crypto.createHash("sha256").update(WIN32_HELPER_CS).digest("hex").slice(0, 12);

function findCscExecutable() {
  const windir = process.env.WINDIR || "C:\\Windows";
  const candidates = [
    path.join(windir, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe"),
    path.join(windir, "Microsoft.NET", "Framework", "v4.0.30319", "csc.exe"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

/** Compiles the C# Win32 docking helper into `outExePath` (used at package build time and as dev fallback). */
export async function compileHelperExe(outExePath) {
  const csc = findCscExecutable();
  if (!csc) {
    throw new Error("未找到系统 .NET Framework 4.x 编译器 (csc.exe)");
  }
  const dir = path.dirname(outExePath);
  await fsp.mkdir(dir, { recursive: true });
  const suffix = `${process.pid}-${Date.now()}`;
  const csPath = path.join(dir, `lceda-win32-${suffix}.cs`);
  const tmpExe = path.join(dir, `lceda-win32-${suffix}.exe`);
  await fsp.writeFile(csPath, WIN32_HELPER_CS, "utf8");

  try {
    await new Promise((resolve, reject) => {
      execFile(
        csc,
        ["/nologo", "/optimize+", "/target:exe", "/r:System.Web.Extensions.dll", `/out:${tmpExe}`, csPath],
        { windowsHide: true, timeout: 20_000 },
        (err, _stdout, stderr) => {
          if (err) reject(new Error((stderr || err.message || "csc 编译失败").trim()));
          else resolve();
        },
      );
    });
    try {
      await fsp.rename(tmpExe, outExePath);
    } catch {
      await fsp.copyFile(tmpExe, outExePath);
    }
    return outExePath;
  } finally {
    await fsp.rm(csPath, { force: true }).catch(() => {});
    if (fs.existsSync(outExePath) && tmpExe !== outExePath) {
      await fsp.rm(tmpExe, { force: true }).catch(() => {});
    }
  }
}

async function ensureHelperExe(cacheDir) {
  const exePath = path.join(cacheDir, `rapid-engineering-lceda-win32-${HELPER_EXE_HASH}.exe`);
  if (fs.existsSync(exePath)) return exePath;
  return compileHelperExe(exePath);
}

let cachedAutoBin;

function probeWindowsInstallPaths(env = process.env) {
  const dirs = [];
  const localApp = env.LOCALAPPDATA;
  const progFiles = env.ProgramFiles || "C:\\Program Files";
  const progFiles86 = env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  if (localApp) {
    dirs.push(path.join(localApp, "Programs", "LCEDA-Pro"));
    dirs.push(path.join(localApp, "LCEDA-Pro"));
    dirs.push(path.join(localApp, "Programs", "JLCEDA-Pro"));
    dirs.push(path.join(localApp, "Programs", "EasyEDA-Pro"));
  }
  for (const base of [progFiles, progFiles86, "C:\\", "D:\\", "D:\\Program Files", "E:\\"]) {
    dirs.push(path.join(base, "LCEDA-Pro"));
    dirs.push(path.join(base, "JLCEDA-Pro"));
    dirs.push(path.join(base, "EasyEDA-Pro"));
  }
  const relCandidates = [
    "lceda-pro.exe",
    path.join("cli", "lceda-pro.exe"),
    path.join("resources", "cli", "lceda-pro.exe"),
    "easyeda-pro.exe",
  ];
  for (const dir of dirs) {
    for (const rel of relCandidates) {
      const candidate = path.join(dir, rel);
      try {
        if (fs.existsSync(candidate)) return candidate;
      } catch {}
    }
  }
  return null;
}

function findInPathWindows(name, env = process.env) {
  const rawPath = env.PATH || env.Path || "";
  const exts = [".exe", ".cmd", ".bat", ""];
  for (const dir of rawPath.split(path.delimiter)) {
    const trimmed = dir.trim().replace(/^"|"$/g, "");
    if (!trimmed) continue;
    for (const ext of exts) {
      const candidate = path.join(trimmed, `${name}${ext}`);
      try {
        if (fs.existsSync(candidate)) return candidate;
      } catch {}
    }
  }
  return null;
}

export function resolveLcedaBin(env = process.env, { customBin = null, platform = process.platform } = {}) {
  const explicit = (typeof customBin === "string" ? customBin.trim() : "") || env.LCEDA_BIN?.trim() || env.EASYEDA_BIN?.trim();
  if (explicit) return explicit;
  if (platform !== "win32") return "lceda-pro";

  const onPath = findInPathWindows("lceda-pro", env);
  if (onPath) return onPath;

  if (cachedAutoBin !== undefined && (cachedAutoBin === null || fs.existsSync(cachedAutoBin))) {
    return cachedAutoBin || "lceda-pro";
  }
  const detected = probeWindowsInstallPaths(env);
  cachedAutoBin = detected;
  return detected || "lceda-pro";
}

function tryParseEnvelope(text) {
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !("ok" in parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCliEnvelope(text) {
  const trimmed = String(text ?? "").replace(/^\uFEFF/, "").trim();
  if (!trimmed) return null;
  const direct = tryParseEnvelope(trimmed);
  if (direct) return direct;
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    const sliced = tryParseEnvelope(trimmed.slice(start, end + 1));
    if (sliced) return sliced;
  }
  const lines = trimmed.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i].trim();
    if (!line.startsWith("{")) continue;
    const parsed = tryParseEnvelope(line);
    if (parsed) return parsed;
  }
  return null;
}

export function runLcedaCli(args, { bin = resolveLcedaBin(), timeoutMs = CLI_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      finish({ ok: false, error: { code: "CLI_TIMEOUT", message: `lceda-pro ${args[0] ?? ""} 超时` }, raw: stdout, stderr, exitCode: null });
    }, timeoutMs);
    timer.unref?.();

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk) => { stdout += chunk; });
    child.stderr?.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (err) => {
      const code = err?.code === "ENOENT" ? "CLI_NOT_FOUND" : "CLI_SPAWN_ERROR";
      finish({
        ok: false,
        error: {
          code,
          message: code === "CLI_NOT_FOUND" ? "未在本机 PATH 中找到 lceda-pro 客户端命令" : String(err?.message ?? err),
        },
        raw: stdout,
        stderr: `${stderr}${err?.message ?? ""}`,
        exitCode: null,
      });
    });
    child.on("close", (code) => {
      const parsed = parseCliEnvelope(stdout);
      if (!parsed) {
        finish({
          ok: false,
          error: { code: "CLI_NO_ENVELOPE", message: `lceda-pro ${args[0] ?? ""} 未返回有效 JSON（exit ${code}）` },
          raw: stdout,
          stderr,
          exitCode: code,
        });
        return;
      }
      finish({ ...parsed, raw: stdout, stderr, exitCode: code });
    });
  });
}

/** Reads Electron's Buffer from win.getNativeWindowHandle() into a decimal HWND string safe for Win32 x64 & x86. */
export function nativeHandleToHwnd(buffer) {
  if (!buffer || typeof buffer.length !== "number") return null;
  if (buffer.length >= 8 && typeof buffer.readBigUInt64LE === "function") {
    const v = buffer.readBigUInt64LE(0);
    return v > 0n ? v.toString() : null;
  }
  if (buffer.length >= 4 && typeof buffer.readUInt32LE === "function") {
    const v = buffer.readUInt32LE(0);
    return v > 0 ? String(v) : null;
  }
  return null;
}

function projectStem(rawPath) {
  if (typeof rawPath !== "string" || !rawPath.trim()) return "";
  const base = path.basename(rawPath.trim());
  return base.replace(/\.eprj3$/i, "").trim().toLowerCase();
}

/** Matches CLI sessions against enumerated Win32 windows by title, project path basename, or sole visible fallback. */
export function matchWindowsToSessions(windows, sessions) {
  const winList = Array.isArray(windows) ? windows : [];
  const sessList = Array.isArray(sessions) ? sessions : [];
  const visibleSessions = sessList.filter((s) => !s.headless);
  const usedHwnds = new Set();
  const sessionToHwnd = new Map();
  const hwndToSession = new Map();

  for (const session of visibleSessions) {
    const titleNeedle = (session.title || "").trim().toLowerCase();
    const stemNeedle = projectStem(session.path);

    let matched = null;
    if (titleNeedle.length >= 2) {
      matched = winList.find((w) => !usedHwnds.has(w.hwnd) && (w.title || "").toLowerCase().includes(titleNeedle));
    }
    if (!matched && stemNeedle.length >= 2) {
      matched = winList.find((w) => !usedHwnds.has(w.hwnd) && (w.title || "").toLowerCase().includes(stemNeedle));
    }
    if (matched) {
      usedHwnds.add(matched.hwnd);
      sessionToHwnd.set(session.sessionId, matched.hwnd);
      hwndToSession.set(matched.hwnd, session);
    }
  }

  const unmatchedSessions = visibleSessions.filter((s) => !sessionToHwnd.has(s.sessionId));
  const unmatchedWindows = winList.filter((w) => !usedHwnds.has(w.hwnd));
  if (unmatchedSessions.length === 1 && unmatchedWindows.length === 1) {
    const s = unmatchedSessions[0];
    const w = unmatchedWindows[0];
    sessionToHwnd.set(s.sessionId, w.hwnd);
    hwndToSession.set(w.hwnd, s);
  }

  return { sessionToHwnd, hwndToSession };
}

/** Picks the best window/session target to dock given optional user-selected sessionId or hwnd. */
export function pickDockTarget({ windows, sessions, preferredSessionId, preferredHwnd }) {
  const { sessionToHwnd, hwndToSession } = matchWindowsToSessions(windows, sessions);
  if (preferredHwnd) {
    const exact = windows.find((w) => w.hwnd === preferredHwnd);
    if (exact) return { window: exact, session: hwndToSession.get(exact.hwnd) ?? null };
  }
  if (preferredSessionId) {
    const hwnd = sessionToHwnd.get(preferredSessionId);
    const exact = hwnd ? windows.find((w) => w.hwnd === hwnd) : null;
    if (exact) {
      const sess = sessions.find((s) => s.sessionId === preferredSessionId) ?? null;
      return { window: exact, session: sess };
    }
  }
  const matchedEntries = sessions
    .filter((s) => !s.headless && sessionToHwnd.has(s.sessionId))
    .map((s) => ({ session: s, window: windows.find((w) => w.hwnd === sessionToHwnd.get(s.sessionId)) }))
    .filter((entry) => Boolean(entry.window));

  const cliWithPath = matchedEntries.find((e) => e.session.origin === "cli" && e.session.path);
  if (cliWithPath) return cliWithPath;
  const anyWithPath = matchedEntries.find((e) => e.session.path);
  if (anyWithPath) return anyWithPath;
  if (matchedEntries[0]) return matchedEntries[0];

  const primaryChrome = windows.find((w) => w.className === "Chrome_WidgetWin_1") ?? windows[0] ?? null;
  if (!primaryChrome) return null;
  return { window: primaryChrome, session: hwndToSession.get(primaryChrome.hwnd) ?? null };
}

/** Persistent native .NET Win32 helper: uses precompiled bundled exe in packaged builds (zero runtime %TEMP% compilation). */
export function createWin32WindowHelper({
  platform = process.platform,
  cacheDir = os.tmpdir(),
  bundledExePath = null,
} = {}) {
  let child = null;
  let readyPromise = null;
  let seq = 0;
  const pending = new Map();
  let disposed = false;
  let helperStatus = platform === "win32" ? "starting" : "error";
  let helperError = platform === "win32" ? null : "原生窗口停靠仅支持 Windows 桌面端";
  let activeExePath = null;

  function failAll(reason) {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.resolve({ ok: false, error: reason });
    }
    pending.clear();
  }

  function ensureStarted() {
    if (platform !== "win32") return Promise.resolve(false);
    if (disposed) return Promise.resolve(false);
    if (readyPromise) return readyPromise;

    helperStatus = "starting";
    readyPromise = (async () => {
      let exePath = null;
      if (bundledExePath && fs.existsSync(bundledExePath)) {
        exePath = bundledExePath;
      } else {
        try {
          exePath = await ensureHelperExe(cacheDir);
        } catch (err) {
          helperStatus = "error";
          helperError = `Win32 停靠助手初始化失败：${String(err?.message ?? err)}`;
          exePath = null;
        }
      }
      if (!exePath || disposed) {
        if (!disposed && !helperError) {
          helperStatus = "error";
          helperError = "未找到 Win32 停靠助手程序（可能被杀毒软件拦截或缺少 .NET Framework 4.x）";
        }
        readyPromise = null;
        return false;
      }
      activeExePath = exePath;

      return new Promise((resolve) => {
        let stderrBuf = "";
        const proc = spawn(exePath, [], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
        child = proc;
        let ready = false;
        const bootTimer = setTimeout(() => {
          if (!ready) {
            ready = true;
            helperStatus = "error";
            helperError = "Win32 停靠助手启动超时（可能被杀毒软件或安全策略拦截）";
            try { proc.kill(); } catch {}
            child = null;
            readyPromise = null;
            resolve(false);
          }
        }, 5_000);
        bootTimer.unref?.();

        proc.stderr?.setEncoding("utf8");
        proc.stderr?.on("data", (chunk) => { stderrBuf = (stderrBuf + chunk).slice(-600); });

        const rl = createInterface({ input: proc.stdout, crlfDelay: Infinity });
        rl.on("line", (line) => {
          const trimmed = line.trim();
          if (!trimmed.startsWith("{")) return;
          let msg;
          try { msg = JSON.parse(trimmed); } catch { return; }
          if (msg.ready === true) {
            if (!ready) {
              ready = true;
              clearTimeout(bootTimer);
              helperStatus = "ready";
              helperError = null;
              resolve(true);
            }
            return;
          }
          const entry = pending.get(msg.id);
          if (entry) {
            pending.delete(msg.id);
            clearTimeout(entry.timer);
            entry.resolve(msg);
          }
        });

        proc.on("error", (err) => {
          const detail = String(err?.message ?? err);
          helperStatus = "error";
          helperError = `Win32 停靠助手无法启动（${detail}，请检查杀毒软件是否拦截）`;
          if (!ready) { ready = true; clearTimeout(bootTimer); resolve(false); }
          child = null;
          readyPromise = null;
          failAll(helperError);
        });
        proc.on("exit", (code) => {
          if (!ready) {
            ready = true;
            clearTimeout(bootTimer);
            helperStatus = "error";
            helperError = `Win32 停靠助手异常退出（exit ${code ?? "?"}${stderrBuf ? `：${stderrBuf.trim()}` : ""}）`;
            resolve(false);
          } else if (!disposed) {
            helperStatus = "error";
            helperError = `Win32 停靠助手已退出（exit ${code ?? "?"}）`;
          }
          child = null;
          readyPromise = null;
          failAll(helperError || "Win32 窗口助手已退出");
        });
      });
    })();
    return readyPromise;
  }

  async function request(cmd, payload = {}) {
    const started = await ensureStarted();
    if (!started || !child || child.killed) {
      return { ok: false, error: helperError || (platform === "win32" ? "Win32 窗口助手不可用" : "原生窗口停靠仅支持 Windows") };
    }
    const id = ++seq;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        resolve({ ok: false, error: `Win32 命令 ${cmd} 超时` });
      }, HELPER_CMD_TIMEOUT_MS);
      timer.unref?.();
      pending.set(id, { resolve, timer });
      try {
        child.stdin.write(`${JSON.stringify({ id, cmd, ...payload })}\n`);
      } catch (err) {
        pending.delete(id);
        clearTimeout(timer);
        resolve({ ok: false, error: String(err?.message ?? err) });
      }
    });
  }

  return {
    supported: platform === "win32",
    status() {
      return { status: helperStatus, error: helperError, exePath: activeExePath, bundled: Boolean(bundledExePath && activeExePath === bundledExePath) };
    },
    warmup() {
      void ensureStarted();
    },
    async listClientWindows(dockedHwnd = null) {
      const res = await request("list", { dockedHwnd });
      return res.ok && Array.isArray(res.value) ? res.value : [];
    },
    async dock({ hwnd, ownerHwnd, x, y, width, height, useChildMode = false }) {
      const res = await request("dock", { hwnd, ownerHwnd, x, y, width, height, useChildMode });
      return res.ok ? res.value : { ok: false, error: res.error ?? "停靠失败" };
    },
    async follow({ hwnd, ownerHwnd, x, y, width, height, visible = true }) {
      const res = await request("follow", { hwnd, ownerHwnd, x, y, width, height, visible });
      return res.ok ? res.value : { ok: false, error: res.error ?? "同步位置失败" };
    },
    async undock(hwnd, { minimize = false } = {}) {
      const res = await request("undock", { hwnd, minimize });
      return res.ok ? res.value : { ok: false, error: res.error ?? "还原窗口失败" };
    },
    async undockAll() {
      if (!child) return { ok: true, restoredCount: 0 };
      const res = await request("undockAll");
      return res.ok ? res.value : { ok: false, error: res.error ?? "还原全部窗口失败" };
    },
    dispose() {
      disposed = true;
      failAll("已释放");
      if (child && !child.killed) {
        try { child.stdin.end(); } catch {}
        try { child.kill(); } catch {}
      }
      child = null;
      readyPromise = null;
    },
  };
}

function normalizeSession(raw) {
  if (!raw || typeof raw !== "object") return null;
  const sessionId = typeof raw.sessionId === "string" ? raw.sessionId : "";
  if (!sessionId) return null;
  return {
    sessionId,
    title: typeof raw.title === "string" ? raw.title : "",
    path: typeof raw.path === "string" ? raw.path : "",
    origin: raw.origin === "cli" ? "cli" : "user",
    headless: raw.headless === true,
  };
}

async function statProjectPath(rawPath) {
  if (!rawPath) return null;
  try {
    const info = await fsp.stat(rawPath);
    if (!info.isDirectory()) {
      return { main: rawPath, dir: path.dirname(rawPath), mtime: Math.round(info.mtimeMs), size: info.size };
    }
    let latestMtime = Math.round(info.mtimeMs);
    let mainFile = rawPath;
    const entries = await fsp.readdir(rawPath, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const full = path.join(rawPath, entry.name);
      const st = await fsp.stat(full).catch(() => null);
      if (!st) continue;
      if (st.mtimeMs > latestMtime) latestMtime = Math.round(st.mtimeMs);
      if (st.isFile() && (/\.eprj3$/i.test(entry.name) || entry.name === "project.json")) mainFile = full;
    }
    return { main: mainFile, dir: rawPath, mtime: latestMtime, size: info.size };
  } catch {
    return null;
  }
}

/** Coordinates S2 native owner-window docking, fast Win32 window matching, and background CLI session tracking. */
export function createLcedaWindowController({
  ownerWindow,
  toScreenRect,
  bundledExePath = null,
  customBin = null,
  helper = createWin32WindowHelper({ bundledExePath }),
  runCli = runLcedaCli,
  onState,
  now = Date.now,
  env = process.env,
  winPollMs = WIN_POLL_MS,
  cliPollMs = CLI_POLL_MS,
} = {}) {
  const useChildMode = env.OMB_LCEDA_CHILD === "1";

  let active = false;
  let disposed = false;
  let wantDocked = false;
  let lastPanelBounds = null;
  let preferredSessionId = null;
  let preferredHwnd = null;
  let customCliBin = typeof customBin === "string" && customBin.trim() ? customBin.trim() : null;

  let dockedHwnd = null;
  let dockedSessionId = null;
  let dockedMode = null;

  let windows = [];
  let sessions = [];
  let connected = false;
  let mode = null;
  let bridgeVersion = null;
  let files = null;
  let lastError = null;
  let updatedAt = 0;

  let winTimer = null;
  let cliTimer = null;
  let burstTimer = null;
  let burstStopTimer = null;
  let winInFlight = null;
  let cliInFlight = null;
  let lastModeCheckedAt = 0;

  function activeCliBin() {
    return resolveLcedaBin(env, { customBin: customCliBin });
  }

  function invokeCli(args, opts = {}) {
    return runCli(args, { bin: activeCliBin(), timeoutMs: CLI_TIMEOUT_MS, ...opts });
  }

  function buildState() {
    const { sessionToHwnd, hwndToSession } = matchWindowsToSessions(windows, sessions);
    const activeWin = dockedHwnd ? windows.find((w) => w.hwnd === dockedHwnd) ?? null : null;
    const activeSess =
      (dockedSessionId ? sessions.find((s) => s.sessionId === dockedSessionId) : null) ??
      (activeWin ? hwndToSession.get(activeWin.hwnd) : null) ??
      sessions.find((s) => !s.headless && s.path) ??
      sessions[0] ??
      null;
    const hStat = typeof helper.status === "function" ? helper.status() : { status: helper.supported ? "ready" : "error", error: null };
    const elevationBlocked = lastError?.code === "ELEVATION_MISMATCH" || windows.some((w) => w.elevated === true);

    return {
      supported: helper.supported,
      connected,
      mode,
      bridgeVersion,
      docked: Boolean(dockedHwnd),
      dockMethod: dockedMode,
      hwnd: dockedHwnd,
      sessionId: activeSess?.sessionId ?? null,
      title: activeSess?.title || activeWin?.title || "",
      path: activeSess?.path || files?.main || "",
      origin: activeSess?.origin ?? null,
      files,
      helperStatus: hStat.status,
      helperError: hStat.error ?? null,
      cliBin: activeCliBin(),
      elevationBlocked,
      windows: windows.map((w) => ({
        hwnd: w.hwnd,
        title: w.title,
        className: w.className,
        sessionId: hwndToSession.get(w.hwnd)?.sessionId ?? null,
      })),
      sessions: sessions.map((s) => ({
        sessionId: s.sessionId,
        title: s.title,
        path: s.path,
        origin: s.origin,
        headless: s.headless,
        hwnd: sessionToHwnd.get(s.sessionId) ?? null,
      })),
      updatedAt,
      error: lastError,
    };
  }

  function emitState() {
    if (disposed) return;
    try { onState?.(buildState()); } catch {}
  }

  function getOwnerHwndAndRect(panelBounds) {
    const win = ownerWindow?.();
    if (!win || win.isDestroyed?.()) return null;
    const ownerHwnd = nativeHandleToHwnd(win.getNativeWindowHandle?.());
    if (!ownerHwnd) return null;
    const minimized = Boolean(win.isMinimized?.());
    const visible = !minimized && (win.isVisible?.() !== false);
    if (!panelBounds || panelBounds.width < 80 || panelBounds.height < 80) {
      return { ownerHwnd, visible: false, rect: null };
    }
    const rect = toScreenRect ? toScreenRect(win, panelBounds) : panelBounds;
    return { ownerHwnd, visible, rect };
  }

  function stopBurst() {
    if (burstTimer) { clearInterval(burstTimer); burstTimer = null; }
    if (burstStopTimer) { clearTimeout(burstStopTimer); burstStopTimer = null; }
  }

  function startBurst() {
    if (!helper.supported || disposed) return;
    stopBurst();
    burstTimer = setInterval(() => {
      if (!active || disposed || dockedHwnd) {
        stopBurst();
        return;
      }
      void pollWindows();
    }, WIN_BURST_POLL_MS);
    burstTimer.unref?.();
    burstStopTimer = setTimeout(stopBurst, WIN_BURST_DURATION_MS);
    burstStopTimer.unref?.();
  }

  async function undockCurrent({ minimize = false } = {}) {
    const prev = dockedHwnd;
    dockedHwnd = null;
    dockedSessionId = null;
    dockedMode = null;
    if (prev) {
      await helper.undock(prev, { minimize });
    }
  }

  async function dockTarget(target, panelBounds) {
    if (!wantDocked || !active || disposed) return false;
    const geo = getOwnerHwndAndRect(panelBounds);
    if (!geo || !geo.rect || !geo.visible) return false;

    if (dockedHwnd && dockedHwnd !== target.window.hwnd) {
      await undockCurrent({ minimize: true });
    }
    if (!wantDocked || !active || disposed) return false;
    const res = await helper.dock({
      hwnd: target.window.hwnd,
      ownerHwnd: geo.ownerHwnd,
      x: Math.round(geo.rect.x),
      y: Math.round(geo.rect.y),
      width: Math.round(geo.rect.width),
      height: Math.round(geo.rect.height),
      useChildMode,
    });
    if (!res?.ok) {
      lastError = { code: res?.code ?? "DOCK_FAILED", message: res?.error ?? "停靠窗口失败" };
      emitState();
      return false;
    }
    if (!wantDocked || !active || disposed) {
      await helper.undock(target.window.hwnd, { minimize: !active && !disposed });
      return false;
    }
    dockedHwnd = target.window.hwnd;
    dockedSessionId = target.session?.sessionId ?? null;
    dockedMode = res.mode ?? "s2";
    lastError = null;
    updatedAt = now();
    stopBurst();
    emitState();
    return true;
  }

  async function syncFollow() {
    if (!dockedHwnd || !wantDocked || !active || disposed) return;
    const geo = getOwnerHwndAndRect(lastPanelBounds);
    if (!geo) return;
    const rect = geo.rect ?? { x: 0, y: 0, width: 100, height: 100 };
    const res = await helper.follow({
      hwnd: dockedHwnd,
      ownerHwnd: geo.ownerHwnd,
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      visible: geo.visible,
    });
    if (res?.gone) {
      dockedHwnd = null;
      dockedSessionId = null;
      dockedMode = null;
      emitState();
    }
  }

  async function pollCli() {
    if (disposed) return;
    if (cliInFlight) return cliInFlight;
    cliInFlight = (async () => {
      const prevSessionSig = sessions.map((s) => `${s.sessionId}:${s.origin}:${s.title}`).join("|");
      const needMode = !connected || mode !== "HALF_OFFLINE" || now() - lastModeCheckedAt >= MODE_POLL_MS;
      const doctorRun = await invokeCli(["doctor"]);
      const val = doctorRun?.ok && doctorRun.value && typeof doctorRun.value === "object" ? doctorRun.value : null;
      connected = Boolean(val?.connected);
      bridgeVersion = typeof val?.bridgeVersion === "string" ? val.bridgeVersion : null;

      if (!doctorRun?.ok) {
        lastError = { code: doctorRun?.error?.code ?? "DOCTOR_FAILED", message: doctorRun?.error?.message ?? "无法连接 lceda-pro" };
        mode = null;
        lastModeCheckedAt = 0;
        sessions = [];
        files = null;
      } else {
        if (lastError?.code !== "ELEVATION_MISMATCH") lastError = null;
        if (connected) {
          const [modeRun, listRun] = await Promise.all([
            needMode ? invokeCli(["mode", "query"]) : Promise.resolve(null),
            invokeCli(["session", "list"]),
          ]);
          if (modeRun?.ok && modeRun.value && typeof modeRun.value === "object") {
            mode = typeof modeRun.value.mode === "string" ? modeRun.value.mode : null;
            lastModeCheckedAt = now();
          }
          sessions = listRun?.ok && Array.isArray(listRun.value)
            ? listRun.value.map(normalizeSession).filter(Boolean)
            : [];
        } else {
          mode = null;
          lastModeCheckedAt = 0;
          sessions = [];
        }
      }

      const nextSessionSig = sessions.map((s) => `${s.sessionId}:${s.origin}:${s.title}`).join("|");
      const activeSess =
        (dockedSessionId ? sessions.find((s) => s.sessionId === dockedSessionId) : null) ??
        sessions.find((s) => !s.headless && s.path) ??
        sessions[0] ??
        null;
      files = activeSess?.path ? await statProjectPath(activeSess.path) : null;
      updatedAt = now();
      emitState();
      if (nextSessionSig !== prevSessionSig && active && wantDocked && helper.supported) {
        void pollWindows();
      }
    })().finally(() => {
      cliInFlight = null;
    });
    return cliInFlight;
  }

  async function pollWindows({ autoDock = true } = {}) {
    if (disposed || !helper.supported) return;
    if (winInFlight) {
      await winInFlight;
      if (!autoDock || dockedHwnd || disposed || !active || !wantDocked || !lastPanelBounds) return;
    }
    winInFlight = (async () => {
      const nextWindows = await helper.listClientWindows(dockedHwnd);
      windows = nextWindows;

      if (dockedHwnd && !windows.some((w) => w.hwnd === dockedHwnd)) {
        dockedHwnd = null;
        dockedSessionId = null;
        dockedMode = null;
      }

      if (autoDock && active && wantDocked && lastPanelBounds) {
        const target = pickDockTarget({ windows, sessions, preferredSessionId, preferredHwnd });
        if (target) {
          if (dockedHwnd !== target.window.hwnd) {
            await dockTarget(target, lastPanelBounds);
          } else {
            dockedSessionId = target.session?.sessionId ?? dockedSessionId;
          }
        }
      }
      updatedAt = now();
      emitState();
    })().finally(() => {
      winInFlight = null;
    });
    return winInFlight;
  }

  function startTimers() {
    if (!winTimer && helper.supported) {
      winTimer = setInterval(() => {
        if (!active || disposed) return;
        void pollWindows();
      }, winPollMs);
      winTimer.unref?.();
    }
    if (!cliTimer) {
      cliTimer = setInterval(() => {
        if (!active || disposed) return;
        void pollCli();
      }, cliPollMs);
      cliTimer.unref?.();
    }
  }

  function stopTimers() {
    stopBurst();
    if (winTimer) { clearInterval(winTimer); winTimer = null; }
    if (cliTimer) { clearInterval(cliTimer); cliTimer = null; }
  }

  return {
    warmup() {
      helper.warmup?.();
    },
    listClientWindows: () => helper.listClientWindows(dockedHwnd),
    async dock(input = {}) {
      if (input.bounds) lastPanelBounds = input.bounds;
      if (input.sessionId !== undefined) preferredSessionId = input.sessionId || null;
      if (input.hwnd !== undefined) preferredHwnd = input.hwnd || null;
      wantDocked = true;
      active = true;
      startTimers();

      if (!helper.supported) {
        lastError = { code: "UNSUPPORTED_PLATFORM", message: "原生窗口停靠仅支持 Windows 桌面端" };
        emitState();
        return buildState();
      }

      // Dock immediately from Win32 window enumeration (~1ms once warm); only wait for CLI if an unknown sessionId was requested.
      const needsSessionLookup = Boolean(preferredSessionId && !sessions.some((s) => s.sessionId === preferredSessionId));
      const cliBackground = pollCli();
      if (needsSessionLookup) {
        await Promise.all([cliBackground, pollWindows({ autoDock: false })]);
        if (!sessions.some((s) => s.sessionId === preferredSessionId)) {
          await pollCli();
        }
      } else {
        await pollWindows({ autoDock: false });
      }
      if (!wantDocked || !active || disposed) {
        void cliBackground;
        return buildState();
      }
      const target = pickDockTarget({ windows, sessions, preferredSessionId, preferredHwnd });
      if (target && lastPanelBounds) {
        if (dockedHwnd !== target.window.hwnd) {
          await dockTarget(target, lastPanelBounds);
        } else {
          await syncFollow();
        }
      } else {
        startBurst();
      }
      void cliBackground;
      return buildState();
    },
    async undock(options = {}) {
      wantDocked = false;
      stopBurst();
      await undockCurrent({ minimize: options?.minimize === true });
      updatedAt = now();
      emitState();
      return buildState();
    },
    async follow(bounds) {
      lastPanelBounds = bounds ?? null;
      if (!dockedHwnd && wantDocked && active && lastPanelBounds && helper.supported) {
        await pollWindows();
        if (!dockedHwnd) startBurst();
      } else {
        await syncFollow();
      }
      return { ok: true, docked: Boolean(dockedHwnd) };
    },
    async syncMainWindow() {
      await syncFollow();
    },
    async state() {
      await Promise.all([pollCli(), helper.supported ? pollWindows({ autoDock: false }) : Promise.resolve()]);
      return buildState();
    },
    currentState: buildState,
    setActive(nextActive) {
      const flag = nextActive === true;
      if (flag === active || disposed) return;
      active = flag;
      if (active) {
        startTimers();
        void pollCli();
        if (helper.supported) void pollWindows();
      } else {
        stopTimers();
        wantDocked = false;
        void undockCurrent({ minimize: true });
      }
    },
    async activate() {
      if (wantDocked) startBurst();
      const run = await invokeCli(["activate"]);
      void pollCli();
      if (helper.supported) void pollWindows();
      return {
        ok: Boolean(run?.ok),
        error: run?.ok ? null : (run?.error?.message ?? "唤起嘉立创 EDA 客户端失败"),
      };
    },
    setCustomBin(nextBin) {
      customCliBin = typeof nextBin === "string" && nextBin.trim() ? nextBin.trim() : null;
      lastModeCheckedAt = 0;
      if (active) {
        void pollCli();
        if (helper.supported) void pollWindows();
      }
      emitState();
      return buildState();
    },
    async dispose() {
      disposed = true;
      active = false;
      wantDocked = false;
      stopTimers();
      dockedHwnd = null;
      dockedSessionId = null;
      dockedMode = null;
      try {
        await helper.undockAll();
      } catch {}
      helper.dispose();
    },
  };
}
