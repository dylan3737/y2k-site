// Where the windows on this screen are, front to back: only their outlines
// (a number, the app's process, a rectangle), never their titles or contents.
// The ladybugs crawl along their top edges (renderer/perch.js).
//   macOS    : the window list of CoreGraphics, through osascript. Outlines need
//              no permission (titles would, and are never asked for).
//   Windows  : EnumWindows through PowerShell. NOT yet seen working on a real
//              Windows computer: written from the documented API.
import { execFile } from 'node:child_process';

// macOS: the on-screen windows of the normal layer, front to back.
export const MAC_SCRIPT = `ObjC.import('CoreGraphics');
const list = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly | $.kCGWindowListExcludeDesktopElements, 0)));
JSON.stringify(list.filter((w) => w.kCGWindowLayer === 0 && w.kCGWindowAlpha > 0.1).map((w) => ({ id: w.kCGWindowNumber, pid: w.kCGWindowOwnerPID, x: w.kCGWindowBounds.X, y: w.kCGWindowBounds.Y, w: w.kCGWindowBounds.Width, h: w.kCGWindowBounds.Height })))`;

// Windows: visible, not minimised, not cloaked (other virtual desktops), not tool windows. EnumWindows goes front to back.
export const WIN_SCRIPT = `Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public class ReaperWindows {
  delegate bool Callback(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool EnumWindows(Callback cb, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int L, T, R, B; }
  public static string All() {
    SetProcessDPIAware();
    var sb = new StringBuilder("[");
    bool first = true;
    EnumWindows((h, p) => {
      if (!IsWindowVisible(h) || IsIconic(h)) return true;
      int cloaked; DwmGetWindowAttribute(h, 14, out cloaked, 4);
      if (cloaked != 0 || (GetWindowLong(h, -20) & 0x80) != 0) return true;
      Rect r; GetWindowRect(h, out r);
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (!first) sb.Append(","); first = false;
      sb.Append("{\\"id\\":" + h.ToInt64() + ",\\"pid\\":" + pid + ",\\"x\\":" + r.L + ",\\"y\\":" + r.T + ",\\"w\\":" + (r.R - r.L) + ",\\"h\\":" + (r.B - r.T) + "}");
      return true;
    }, IntPtr.Zero);
    return sb.Append("]").ToString();
  }
}
'@
[ReaperWindows]::All()`;

// What the script printed, as windows: only whole numbers are kept.
export function parse(text) {
  let list;
  try { list = JSON.parse(String(text).trim()); } catch { return []; }
  if (!Array.isArray(list)) return [];
  const n = (v) => (Number.isFinite(v) ? Math.round(v) : null);
  return list.map((w) => ({ id: n(w && w.id), pid: n(w && w.pid), x: n(w && w.x), y: n(w && w.y), w: n(w && w.w), h: n(w && w.h) }))
    .filter((w) => w.id !== null && w.x !== null && w.y !== null && w.w > 0 && w.h > 0);
}

export const MIN_W = 160;
export const MIN_H = 100;
export const MOST = 12;

// The windows a ladybug may walk on, in the overlay's own coordinates (`area`
// is where the overlay is on the desktop): not his own, big enough to be a
// window, with a top edge on the screen and clear of its very top (a
// maximised window's edge is the top of the screen), kept in front-to-back order.
export function usable(list, { area, ownPids = [], toDip = (r) => r } = {}) {
  const out = [];
  for (const raw of list) {
    if (ownPids.includes(raw.pid)) continue;
    const r = toDip({ x: raw.x, y: raw.y, width: raw.w, height: raw.h });
    const x = Math.round(r.x - area.x);
    const y = Math.round(r.y - area.y);
    if (r.width < MIN_W || r.height < MIN_H) continue;
    if (y < 40 || y > area.height - 120) continue;
    if (x + r.width < 80 || x > area.width - 80) continue;
    out.push({ id: raw.id, x, y, w: Math.round(r.width), h: Math.round(r.height) });
    if (out.length >= MOST) break;
  }
  return out;
}

// One look at the windows, or [] when it cannot be had.
export function read({ platform = process.platform, run = execFile, timeout = 4000 } = {}) {
  return new Promise((resolve) => {
    const done = (err, stdout) => resolve(err ? [] : parse(stdout));
    if (platform === 'darwin') return run('osascript', ['-l', 'JavaScript', '-e', MAC_SCRIPT], { timeout }, done);
    if (platform === 'win32') {
      return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(WIN_SCRIPT, 'utf16le').toString('base64')], { timeout, windowsHide: true }, done);
    }
    resolve([]);
  });
}
