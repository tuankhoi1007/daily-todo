#[cfg(target_os = "macos")]
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

#[cfg(target_os = "windows")]
static PREV_WNDPROC: OnceLock<isize> = OnceLock::new();

/// False while the widget is hidden. macOS keeps the window up for the hot
/// corner, but a hidden window must not paint glass or it leaves a glow.
#[cfg(target_os = "macos")]
static WIDGET_SHOWN: AtomicBool = AtomicBool::new(false);

/// True when the hidden widget keeps a faint line on the screen edge where
/// the tab sits. The window then stays up, click-through and without glass.
#[cfg(target_os = "macos")]
static EDGE_HINT: AtomicBool = AtomicBool::new(false);

/// Edge-tab rectangle in the same top-left pixels as the cursor, grown out to
/// the screen corner the tab is parked on.
#[cfg(target_os = "macos")]
static PLACED: Mutex<Option<[i32; 4]>> = Mutex::new(None);

/// Screens with no menu bar right now, because another app is fullscreen or
/// the menu bar auto-hides: `[left, right, top, reach]` in cursor pixels.
#[cfg(target_os = "macos")]
static OPEN_TOPS: Mutex<Vec<[i32; 4]>> = Mutex::new(Vec::new());

/// How far below a menu-bar-less screen top the strip may start and still be
/// stretched up to it. Covers a top-anchored tab, never a bottom one.
#[cfg(target_os = "macos")]
const OPEN_TOP_REACH_PT: f64 = 96.0;

/// Last frame, so a later focus or effect can re-clip without a new resize.
#[cfg(any(target_os = "windows", target_os = "macos"))]
#[derive(Clone)]
struct Clip {
    width: f64,
    height: f64,
    radius: f64,
    pad: f64,
    material: String,
    #[allow(dead_code)]
    dark: bool,
    /// Island paints its own pill, so the native glass sheet stays off.
    #[allow(dead_code)]
    flat: bool,
    #[allow(dead_code)]
    is_edge: bool,
    #[allow(dead_code)]
    dock: String,
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
static CLIP: Mutex<Option<Clip>> = Mutex::new(None);

/// Rounded blur region DWM is still using. The empty clear-mode region is not stored.
#[cfg(target_os = "windows")]
static BLUR_REGION: Mutex<isize> = Mutex::new(0);

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager};

static STARTED: OnceLock<Instant> = OnceLock::new();

#[tauri::command]
fn startup_elapsed_ms() -> u128 {
    STARTED.get().map(|t| t.elapsed().as_millis()).unwrap_or(0)
}

/// Moves and resizes the widget in one IPC call, then clips the native window
/// to a rounded rectangle so acrylic does not square off the CSS corners.
#[tauri::command]
fn place_window(
    window: tauri::WebviewWindow,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    radius: f64,
    pad: f64,
    material: String,
    dark: bool,
    flat: bool,
    shown: bool,
    is_edge: bool,
    dock: String,
) -> Result<(), String> {
    #[cfg(not(target_os = "macos"))]
    let _ = shown;
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let _ = (is_edge, &dock);
    window
        .set_size(tauri::Size::Logical(tauri::LogicalSize { width, height }))
        .map_err(|error| error.to_string())?;
    window
        .set_position(tauri::Position::Logical(tauri::LogicalPosition { x, y }))
        .map_err(|error| error.to_string())?;
    // Shadow and effects can put the caption buttons back on Windows.
    let _ = window.set_title("");
    let _ = window.set_decorations(false);
    let _ = window.set_shadow(false);
    #[cfg(any(target_os = "windows", target_os = "macos"))]
    {
        *CLIP.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(Clip {
            width,
            height,
            radius,
            pad,
            material,
            dark,
            flat,
            is_edge,
            dock,
        });
    }
    #[cfg(target_os = "windows")]
    {
        finish_window(&window);
        // The resize can land after the first clip and leave a square fringe.
        let later = window.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(60));
            finish_window(&later);
        });
    }
    #[cfg(target_os = "macos")]
    {
        WIDGET_SHOWN.store(shown, Ordering::SeqCst);
        // AppKit window state and vibrancy must run on the main thread.
        schedule_macos_finish(&window);
        let later = window.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(60));
            schedule_macos_finish(&later);
        });
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let _ = (radius, pad, material, dark, flat);
    Ok(())
}

/// Physical-pixel strip along the screen edge that reveals the hidden widget.
static HOT_ZONE: Mutex<Option<[i32; 4]>> = Mutex::new(None);

#[tauri::command]
fn set_hot_zone(zone: Option<[i32; 4]>) {
    let zone = zone.map(prefer_placed_zone);
    *HOT_ZONE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = zone;
}

/// On macOS the frontend zone is built from monitor coordinates that do not
/// match the cursor. Prefer the rectangle measured from the placed window.
#[cfg(target_os = "macos")]
fn prefer_placed_zone(fallback: [i32; 4]) -> [i32; 4] {
    PLACED
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .unwrap_or(fallback)
}

#[cfg(not(target_os = "macos"))]
fn prefer_placed_zone(fallback: [i32; 4]) -> [i32; 4] {
    fallback
}

/// Thin 4pt strip along the screen bezel the edge tab sits on. Stays clear of
/// the macOS menu bar and window traffic-light buttons so top-left clicks go through.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn edge_strip_zone(x: i32, y: i32, w: i32, h: i32, scale: f64, dock: &str) -> [i32; 4] {
    let strip = (4.0 * scale).round().max(2.0) as i32;
    match dock {
        "right" => [x + w - strip, y, strip * 2, h.max(1)],
        "top" => [x, y - strip, w.max(1), strip * 2],
        "bottom" => [x, y + h - strip, w.max(1), strip * 2],
        _ => [x - strip, y, strip * 2, h.max(1)],
    }
}

/// Over a fullscreen app the menu bar is hidden, so the top corner is where
/// the cursor lands. Stretch a top-anchored strip up to that screen's edge.
/// Screens that still show a menu bar keep the short strip and its clear corner.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn reach_open_top(zone: [i32; 4], open_tops: &[[i32; 4]]) -> [i32; 4] {
    let [x, y, w, h] = zone;
    for &[left, right, top, reach] in open_tops {
        let on_screen = x < right && x + w > left;
        if on_screen && y >= top && y - top <= reach {
            return [x, top, w, y + h - top];
        }
    }
    zone
}

/// Polls the cursor so the widget can stay click-through while hidden.
/// Emits `hot-edge` once per entry, after a short dwell so that flicking
/// past the corner on the way to a browser tab does not pop it open.
#[cfg(any(target_os = "windows", target_os = "macos"))]
fn watch_hot_zone(app: tauri::AppHandle) {
    const DWELL_POLLS: u32 = 2;
    std::thread::spawn(move || {
        let mut inside_polls = 0u32;
        loop {
            std::thread::sleep(Duration::from_millis(60));
            #[cfg(target_os = "macos")]
            if WIDGET_SHOWN.load(Ordering::SeqCst) {
                inside_polls = 0;
                if let Some(window) = app.get_webview_window("main") {
                    let _ = app.run_on_main_thread(move || point_at_tab(&window));
                }
                continue;
            }
            let zone = *HOT_ZONE
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            let Some(zone) = zone else {
                inside_polls = 0;
                continue;
            };
            #[cfg(target_os = "macos")]
            let zone = reach_open_top(
                zone,
                &OPEN_TOPS
                    .lock()
                    .unwrap_or_else(|poisoned| poisoned.into_inner()),
            );
            let [x, y, w, h] = zone;
            let Some((px, py)) = cursor_physical(&app) else {
                continue;
            };
            let inside = px >= x && py >= y && px < x + w && py < y + h;
            if !inside {
                inside_polls = 0;
                continue;
            }
            inside_polls = inside_polls.saturating_add(1);
            if inside_polls == DWELL_POLLS {
                let _ = app.emit("hot-edge", ());
            }
        }
    });
}

#[cfg(target_os = "windows")]
fn cursor_physical(_app: &tauri::AppHandle) -> Option<(i32, i32)> {
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;

    let mut point = POINT::default();
    if unsafe { GetCursorPos(&mut point) }.is_err() {
        return None;
    }
    Some((point.x, point.y))
}

/// Uses Tauri's own cursor query so the pointer matches `outer_position` on
/// Retina displays and across monitors with different scale factors.
#[cfg(target_os = "macos")]
fn cursor_physical(app: &tauri::AppHandle) -> Option<(i32, i32)> {
    let pos = app.cursor_position().ok()?;
    Some((pos.x.round() as i32, pos.y.round() as i32))
}

/// Hides the native sheet while the widget is click-through, and brings it
/// back when the edge strip, the shortcut, or the tray shows the tab again.
#[tauri::command]
fn set_widget_visible(window: tauri::WebviewWindow, visible: bool) {
    #[cfg(target_os = "macos")]
    {
        WIDGET_SHOWN.store(visible, Ordering::SeqCst);
        schedule_macos_finish(&window);
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (window, visible);
}

/// Turns the faint edge line of the hidden widget on or off.
#[tauri::command]
fn set_edge_hint(window: tauri::WebviewWindow, on: bool) {
    #[cfg(target_os = "macos")]
    {
        EDGE_HINT.store(on, Ordering::SeqCst);
        schedule_macos_finish(&window);
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (window, on);
}

#[tauri::command]
fn hide_caption(window: tauri::WebviewWindow) {
    let _ = window.set_title("");
    let _ = window.set_decorations(false);
    let _ = window.set_shadow(false);
    #[cfg(target_os = "windows")]
    finish_window(&window);
    #[cfg(target_os = "macos")]
    schedule_macos_finish(&window);
}

/// Windows 11 puts the caption back when an undecorated window is activated
/// or when acrylic is applied. Drop those style bits every time that happens.
#[cfg(target_os = "windows")]
fn strip_native_chrome(window: &tauri::WebviewWindow) {
    use windows::Win32::Graphics::Dwm::{
        DWMNCRP_DISABLED, DWMWA_BORDER_COLOR, DWMWA_NCRENDERING_POLICY,
        DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND, DwmSetWindowAttribute,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GWL_STYLE, GWLP_WNDPROC, GetWindowLongPtrW, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE,
        SWP_NOSIZE, SWP_NOZORDER, SetWindowLongPtrW, SetWindowPos, SetWindowTextW, WS_CAPTION,
        WS_MAXIMIZEBOX, WS_MINIMIZEBOX, WS_POPUP, WS_SYSMENU, WS_THICKFRAME,
    };

    let Some(hwnd) = host_hwnd(window) else {
        return;
    };
    let _ = window.set_title("");
    unsafe {
        let _ = SetWindowTextW(hwnd, windows::core::w!(""));
        let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
        let remove =
            (WS_CAPTION.0 | WS_THICKFRAME.0 | WS_SYSMENU.0 | WS_MINIMIZEBOX.0 | WS_MAXIMIZEBOX.0)
                as isize;
        let desired = (style & !remove) | (WS_POPUP.0 as isize);
        if desired != style {
            SetWindowLongPtrW(hwnd, GWL_STYLE, desired);
        }
        if PREV_WNDPROC.get().is_none() {
            let previous =
                SetWindowLongPtrW(hwnd, GWLP_WNDPROC, borderless_wndproc as *const () as isize);
            let _ = PREV_WNDPROC.set(previous);
        }
        let policy = DWMNCRP_DISABLED.0;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_NCRENDERING_POLICY,
            &policy as *const _ as *const _,
            std::mem::size_of_val(&policy) as u32,
        );
        // Windows 11 otherwise adds its own square-ish corner and 1px border
        // around the transparent window, which shows up as a faint frame.
        let corners = DWMWCP_DONOTROUND.0;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &corners as *const _ as *const _,
            std::mem::size_of_val(&corners) as u32,
        );
        let no_border: u32 = 0xFFFF_FFFE;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_BORDER_COLOR,
            &no_border as *const _ as *const _,
            std::mem::size_of_val(&no_border) as u32,
        );
        let _ = SetWindowPos(
            hwnd,
            None,
            0,
            0,
            0,
            0,
            SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
        );
    }
}

#[cfg(target_os = "windows")]
unsafe extern "system" fn borderless_wndproc(
    hwnd: windows::Win32::Foundation::HWND,
    msg: u32,
    wparam: windows::Win32::Foundation::WPARAM,
    lparam: windows::Win32::Foundation::LPARAM,
) -> windows::Win32::Foundation::LRESULT {
    use windows::Win32::UI::WindowsAndMessaging::{
        CallWindowProcW, WM_NCACTIVATE, WM_NCCALCSIZE, WM_NCPAINT, WNDPROC,
    };

    // Acrylic extends the caption into the client area. Claiming the whole
    // window as client, and skipping non-client paints, keeps that title off.
    if msg == WM_NCCALCSIZE && wparam.0 == 1 {
        return windows::Win32::Foundation::LRESULT(0);
    }
    if msg == WM_NCPAINT {
        return windows::Win32::Foundation::LRESULT(0);
    }
    if msg == WM_NCACTIVATE {
        return windows::Win32::Foundation::LRESULT(1);
    }

    let Some(previous) = PREV_WNDPROC.get().copied() else {
        return windows::Win32::Foundation::LRESULT(0);
    };
    type RawProc = unsafe extern "system" fn(
        windows::Win32::Foundation::HWND,
        u32,
        windows::Win32::Foundation::WPARAM,
        windows::Win32::Foundation::LPARAM,
    ) -> windows::Win32::Foundation::LRESULT;
    unsafe {
        let proc: RawProc = std::mem::transmute(previous);
        let wrapped: WNDPROC = Some(proc);
        CallWindowProcW(wrapped, hwnd, msg, wparam, lparam)
    }
}

/// Blur is clipped with DWM's blur region, not a rectangular backdrop.
/// Accent and the Win11 system sheet both paint a square, so they stay off.
/// Clear mode restores the empty blur region the window was created with.
#[cfg(target_os = "windows")]
fn finish_window(window: &tauri::WebviewWindow) {
    let clip = CLIP
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .clone();
    let Some(hwnd) = host_hwnd(window) else {
        return;
    };
    set_backdrop(hwnd, 0);
    set_accent(hwnd, 0, 0);
    let flat = clip.as_ref().map(|item| item.flat).unwrap_or(false);
    if let Some(clip) = clip {
        // Island is an opaque pill. A native blur sheet behind it leaves a square edge.
        if flat || clip.material == "clear" || clip.radius <= 0.0 {
            set_empty_blur(hwnd);
        } else {
            set_rounded_blur(window, hwnd, &clip);
        }
    }
    clear_window_region(hwnd);
    strip_native_chrome(window);
    if flat {
        if let Some(clip) = CLIP
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone()
        {
            // The leftmost pixel of a transparent window stays a faint straight line.
            clip_outer_pixel(window, hwnd, &clip);
        }
    }
}

/// Records which screens have no menu bar on the active Space. NSScreen is
/// main-thread only, so the hot-zone poller reads the result from `OPEN_TOPS`.
/// macOS keeps reporting the menu bar in `visibleFrame` while another app is
/// fullscreen, so the windows on screen are checked as well.
#[cfg(target_os = "macos")]
fn refresh_open_tops() {
    use objc2::MainThreadMarker;
    use objc2_app_kit::NSScreen;

    let Some(mtm) = MainThreadMarker::new() else {
        return;
    };
    let screens = NSScreen::screens(mtm).to_vec();
    let Some(primary) = screens.first() else {
        return;
    };
    // The cursor is flipped against the primary screen and scaled by it.
    let primary_height = primary.frame().size.height;
    let scale = primary.backingScaleFactor().max(1.0);
    let px = |value: f64| (value * scale).round() as i32;
    // Top-left points, the same space CGWindowList reports window bounds in.
    let rects: Vec<[f64; 4]> = screens
        .iter()
        .map(|screen| {
            let frame = screen.frame();
            [
                frame.origin.x,
                primary_height - (frame.origin.y + frame.size.height),
                frame.size.width,
                frame.size.height,
            ]
        })
        .collect();
    let windows = other_app_windows();
    let open_tops: Vec<[i32; 4]> = screens
        .iter()
        .zip(&rects)
        .filter_map(|(screen, &rect)| {
            let frame = screen.frame();
            let visible = screen.visibleFrame();
            let frame_top = frame.origin.y + frame.size.height;
            let visible_top = visible.origin.y + visible.size.height;
            let auto_hidden = visible_top >= frame_top - 0.5;
            if !auto_hidden && !fullscreen_on(rect, &windows, &rects) {
                return None;
            }
            let [x, y, w, _] = rect;
            Some([px(x), px(x + w), px(y), px(OPEN_TOP_REACH_PT)])
        })
        .collect();
    *OPEN_TOPS
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = open_tops;
}

/// True when another app is fullscreen on this screen in the active Space:
/// one of its windows fills the whole screen, menu bar band included, or its
/// hidden fullscreen title bar is parked right above the screen's top edge.
/// Rects are `[x, y, w, h]` in top-left points.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn fullscreen_on(screen: [f64; 4], windows: &[[f64; 4]], screens: &[[f64; 4]]) -> bool {
    const SLACK: f64 = 1.0;
    let [sx, sy, sw, sh] = screen;
    let near = |a: f64, b: f64| (a - b).abs() <= SLACK;
    let on_any_screen = |[wx, wy, ww, wh]: [f64; 4]| {
        screens.iter().any(|&[x, y, w, h]| {
            wx < x + w - SLACK && wx + ww > x + SLACK && wy < y + h - SLACK && wy + wh > y + SLACK
        })
    };
    windows.iter().any(|&window| {
        let [wx, wy, ww, wh] = window;
        let spans_width = near(wx, sx) && ww >= sw - SLACK;
        let fills = spans_width && near(wy, sy) && wh >= sh - SLACK;
        let title_bar_above = spans_width && near(wy + wh, sy) && !on_any_screen(window);
        fills || title_bar_above
    })
}

/// Bounds of the normal-level windows of other apps on the active Space,
/// in top-left points.
#[cfg(target_os = "macos")]
fn other_app_windows() -> Vec<[f64; 4]> {
    use macos_cg::*;

    let own_pid = std::process::id() as i64;
    let mut found = Vec::new();
    unsafe {
        let list = CGWindowListCopyWindowInfo(ON_SCREEN_ONLY | EXCLUDE_DESKTOP, 0);
        if list.is_null() {
            return found;
        }
        for index in 0..CFArrayGetCount(list) {
            let info = CFArrayGetValueAtIndex(list, index);
            if info.is_null() {
                continue;
            }
            let (Some(layer), Some(pid)) = (
                number(CFDictionaryGetValue(info, kCGWindowLayer)),
                number(CFDictionaryGetValue(info, kCGWindowOwnerPID)),
            ) else {
                continue;
            };
            if layer != 0 || pid == own_pid {
                continue;
            }
            let bounds = CFDictionaryGetValue(info, kCGWindowBounds);
            let mut rect = CGRect::default();
            if !bounds.is_null() && CGRectMakeWithDictionaryRepresentation(bounds, &mut rect) {
                found.push([rect.origin.x, rect.origin.y, rect.size.width, rect.size.height]);
            }
        }
        CFRelease(list);
    }
    found
}

#[cfg(target_os = "macos")]
unsafe fn number(value: macos_cg::CFTypeRef) -> Option<i64> {
    let mut out = 0i64;
    if value.is_null() {
        return None;
    }
    let ok = unsafe {
        macos_cg::CFNumberGetValue(value, macos_cg::NUMBER_SINT64, (&mut out as *mut i64).cast())
    };
    (ok != 0).then_some(out)
}

/// The few CoreGraphics / CoreFoundation calls the window check needs.
#[cfg(target_os = "macos")]
#[allow(non_upper_case_globals)]
mod macos_cg {
    use std::ffi::c_void;

    pub type CFTypeRef = *const c_void;
    pub const ON_SCREEN_ONLY: u32 = 1 << 0;
    pub const EXCLUDE_DESKTOP: u32 = 1 << 4;
    pub const NUMBER_SINT64: isize = 4;

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    pub struct CGPoint {
        pub x: f64,
        pub y: f64,
    }

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    pub struct CGSize {
        pub width: f64,
        pub height: f64,
    }

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    pub struct CGRect {
        pub origin: CGPoint,
        pub size: CGSize,
    }

    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        pub static kCGWindowLayer: CFTypeRef;
        pub static kCGWindowBounds: CFTypeRef;
        pub static kCGWindowOwnerPID: CFTypeRef;
        pub fn CGWindowListCopyWindowInfo(option: u32, relative_to: u32) -> CFTypeRef;
        pub fn CGRectMakeWithDictionaryRepresentation(dict: CFTypeRef, rect: *mut CGRect) -> bool;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        pub fn CFArrayGetCount(array: CFTypeRef) -> isize;
        pub fn CFArrayGetValueAtIndex(array: CFTypeRef, index: isize) -> CFTypeRef;
        pub fn CFDictionaryGetValue(dict: CFTypeRef, key: CFTypeRef) -> CFTypeRef;
        pub fn CFNumberGetValue(number: CFTypeRef, kind: isize, out: *mut c_void) -> u8;
        pub fn CFRelease(value: CFTypeRef);
    }
}

/// A Space swipe can order the window out. Pull it back onto the active Space
/// while the widget is meant to be on screen. The same tick notes which
/// screens lost their menu bar, so a fullscreen Space opens from its corner.
#[cfg(target_os = "macos")]
fn follow_active_space(window: tauri::WebviewWindow) {
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(Duration::from_millis(350));
            let queued = window.clone();
            let joined = queued.clone().run_on_main_thread(move || {
                refresh_open_tops();
                if let Some(ns) = ns_window(&queued) {
                    make_panel(ns);
                }
                let shown = WIDGET_SHOWN.load(Ordering::SeqCst);
                if !shown && !EDGE_HINT.load(Ordering::SeqCst) {
                    return;
                }
                let present = ns_window(&queued)
                    .is_some_and(|ns| ns.isVisible() && ns.isOnActiveSpace());
                if present {
                    return;
                }
                configure_macos_window(&queued);
                if let Some(ns) = ns_window(&queued) {
                    ns.setAlphaValue(1.0);
                    ns.setIgnoresMouseEvents(!shown);
                    ns.orderFrontRegardless();
                }
            });
            if joined.is_err() {
                break;
            }
        }
    });
}

/// macOS ignores cursor changes from an app that is not active, and the tab is
/// mostly pointed at while another app is. The window server has a per-process
/// switch for that. It is looked up by name, so a system without it only loses the hand.
#[cfg(target_os = "macos")]
fn allow_background_cursor() {
    use objc2_foundation::{NSNumber, NSString};
    use std::ffi::{c_char, c_void};

    unsafe extern "C" {
        fn dlsym(handle: *mut c_void, symbol: *const c_char) -> *mut c_void;
    }
    const RTLD_DEFAULT: *mut c_void = -2isize as *mut c_void;

    unsafe {
        let connection = dlsym(RTLD_DEFAULT, c"_CGSDefaultConnection".as_ptr());
        let set = dlsym(RTLD_DEFAULT, c"CGSSetConnectionProperty".as_ptr());
        if connection.is_null() || set.is_null() {
            return;
        }
        let connection: extern "C" fn() -> i32 = std::mem::transmute(connection);
        let set: extern "C" fn(i32, i32, *const NSString, *const NSNumber) -> i32 =
            std::mem::transmute(set);
        let id = connection();
        let key = NSString::from_str("SetsCursorInBackground");
        let on = NSNumber::new_bool(true);
        set(id, id, &*key, &*on);
    }
}

/// Shows the hand over the tab. WebKit skips hover and cursor work in a window
/// without focus, so the page's own `cursor: pointer` never applies there.
#[cfg(target_os = "macos")]
fn point_at_tab(window: &tauri::WebviewWindow) {
    use objc2_app_kit::{NSCursor, NSEvent};

    static HAND: AtomicBool = AtomicBool::new(false);
    let pad = CLIP
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .as_ref()
        .filter(|clip| clip.is_edge)
        .map(|clip| clip.pad);
    let over = pad.zip(ns_window(window)).is_some_and(|(pad, ns)| {
        let mouse = NSEvent::mouseLocation();
        let frame = ns.frame();
        WIDGET_SHOWN.load(Ordering::SeqCst)
            && ns.isVisible()
            && mouse.x >= frame.origin.x + pad
            && mouse.x <= frame.origin.x + frame.size.width - pad
            && mouse.y >= frame.origin.y + pad
            && mouse.y <= frame.origin.y + frame.size.height - pad
    });
    if over {
        // Repeated on every tick: the app underneath may put its own cursor back.
        NSCursor::pointingHandCursor().set();
        HAND.store(true, Ordering::SeqCst);
    } else if HAND.swap(false, Ordering::SeqCst) {
        NSCursor::arrowCursor().set();
    }
}

#[cfg(target_os = "macos")]
fn schedule_macos_finish(window: &tauri::WebviewWindow) {
    let queued = window.clone();
    let _ = queued
        .clone()
        .run_on_main_thread(move || finish_window(&queued));
}

#[cfg(target_os = "macos")]
fn remember_reveal_rect(window: &tauri::WebviewWindow, dock: &str) {
    let Ok(pos) = window.outer_position() else {
        return;
    };
    let Ok(size) = window.outer_size() else {
        return;
    };
    let win_scale = window.scale_factor().unwrap_or(1.0).max(1.0);
    let pri_scale = window
        .primary_monitor()
        .ok()
        .flatten()
        .map(|monitor| monitor.scale_factor())
        .unwrap_or(win_scale)
        .max(1.0);
    let ratio = pri_scale / win_scale;
    let x = (pos.x as f64 * ratio).round() as i32;
    let y = (pos.y as f64 * ratio).round() as i32;
    let w = (size.width as f64 * ratio).round() as i32;
    let h = (size.height as f64 * ratio).round() as i32;
    let zone = edge_strip_zone(x, y, w, h, pri_scale, dock);
    *PLACED
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(zone);
    let mut hot = HOT_ZONE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    if hot.is_some() {
        *hot = Some(zone);
    }
}

#[cfg(target_os = "macos")]
fn ns_window<'a>(window: &'a tauri::WebviewWindow) -> Option<&'a objc2_app_kit::NSWindow> {
    use std::ptr::NonNull;

    let raw = window.ns_window().ok()?;
    let ptr = NonNull::new(raw)?;
    Some(unsafe { ptr.cast::<objc2_app_kit::NSWindow>().as_ref() })
}

/// Joins all Spaces including macOS Fullscreen Spaces without stealing focus.
#[cfg(target_os = "macos")]
fn configure_macos_window(window: &tauri::WebviewWindow) {
    use objc2_app_kit::{NSStatusWindowLevel, NSWindowCollectionBehavior};

    let Some(ns) = ns_window(window) else {
        return;
    };
    make_panel(ns);
    // Stationary pins the window to the Space where it first appeared, so a
    // swipe to another desktop or fullscreen Space leaves it behind.
    ns.setCollectionBehavior(
        NSWindowCollectionBehavior::CanJoinAllSpaces
            | NSWindowCollectionBehavior::FullScreenAuxiliary
            | NSWindowCollectionBehavior::IgnoresCycle,
    );
    ns.setLevel(NSStatusWindowLevel);
    ns.setHidesOnDeactivate(false);
}

/// macOS only lets a non-activating panel sit over another app's fullscreen
/// Space. A plain NSWindow is kept off it whatever its Space flags, and still
/// reports `isOnActiveSpace`. Tauri builds a plain window, so its class is
/// swapped once for an NSPanel subclass, as tauri-nspanel does. tao can reset
/// the style mask later, so the non-activating bit is checked on every call.
#[cfg(target_os = "macos")]
fn make_panel(ns: &objc2_app_kit::NSWindow) {
    use objc2::runtime::{AnyClass, AnyObject, Bool, ClassBuilder, Sel};
    use objc2::sel;
    use objc2_app_kit::NSWindowStyleMask;

    const PANEL: &std::ffi::CStr = c"GlassDailyPanel";
    static PANEL_CLASS: OnceLock<Option<&'static AnyClass>> = OnceLock::new();

    extern "C-unwind" fn can_become_key(_this: &AnyObject, _cmd: Sel) -> Bool {
        // A borderless panel refuses key status, which would block typing.
        Bool::YES
    }

    let object: &AnyObject = ns.as_ref();
    let current = object.class();
    if current.name() != PANEL {
        let panel = PANEL_CLASS.get_or_init(|| {
            let superclass = AnyClass::get(c"NSPanel")?;
            let mut builder = ClassBuilder::new(PANEL, superclass)?;
            unsafe {
                builder.add_method(
                    sel!(canBecomeKeyWindow),
                    can_become_key as extern "C-unwind" fn(_, _) -> _,
                );
            }
            // tao keeps its own state after NSWindow's fields. Pad the panel to
            // the same size so that memory stays where tao expects it.
            let pad = current
                .instance_size()
                .saturating_sub(superclass.instance_size());
            for index in 0..pad {
                let name = std::ffi::CString::new(format!("_glass_pad{index}")).ok()?;
                builder.add_ivar::<u8>(&name);
            }
            Some(builder.register())
        });
        let Some(panel) = *panel else {
            return;
        };
        if panel.instance_size() != current.instance_size() {
            return;
        }
        unsafe {
            AnyObject::set_class(object, panel);
        }
    }
    let mask = ns.styleMask();
    if !mask.contains(NSWindowStyleMask::NonactivatingPanel) {
        ns.setStyleMask(mask | NSWindowStyleMask::NonactivatingPanel);
    }
}

#[cfg(target_os = "macos")]
fn clear_native_window(window: &tauri::WebviewWindow) {
    use objc2_app_kit::NSColor;

    let Some(ns) = ns_window(window) else {
        return;
    };
    ns.setOpaque(false);
    ns.setHasShadow(false);
    let clear = NSColor::clearColor();
    ns.setBackgroundColor(Some(&clear));
}

/// Tags used by window-vibrancy 0.8 for NSGlassEffectViewTagged / NSVisualEffectViewTagged.
#[cfg(target_os = "macos")]
const EFFECT_TAGS: [isize; 2] = [96945937, 91376254];

/// Material, dark and radius the current native sheet was built with.
#[cfg(target_os = "macos")]
static SHEET: Mutex<Option<(String, bool, f64)>> = Mutex::new(None);

#[cfg(target_os = "macos")]
fn content_view(window: &tauri::WebviewWindow) -> Option<&objc2_app_kit::NSView> {
    let ptr = std::ptr::NonNull::new(window.ns_view().ok()?)?;
    Some(unsafe { ptr.cast::<objc2_app_kit::NSView>().as_ref() })
}

#[cfg(target_os = "macos")]
fn sheet_frame(view: &objc2_app_kit::NSView, pad: f64) -> objc2_foundation::NSRect {
    let inset = pad.max(0.0);
    let mut frame = view.bounds();
    frame.origin.x += inset;
    frame.origin.y += inset;
    frame.size.width = (frame.size.width - inset * 2.0).max(1.0);
    frame.size.height = (frame.size.height - inset * 2.0).max(1.0);
    frame
}

/// Removes the native sheet together with the holder that clips it.
#[cfg(target_os = "macos")]
fn clear_sheet(window: &tauri::WebviewWindow) {
    let holder = content_view(window).and_then(|view| {
        let sheet = EFFECT_TAGS.iter().find_map(|tag| view.viewWithTag(*tag))?;
        let parent = unsafe { sheet.superview() }?;
        (!std::ptr::eq(&*parent, view)).then_some(parent)
    });
    let _ = window_vibrancy::clear_liquid_glass(window);
    let _ = window_vibrancy::clear_vibrancy(window);
    if let Some(holder) = holder {
        holder.removeFromSuperview();
    }
    *SHEET.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = None;
}

/// Moves window-vibrancy's sheet into a rounded holder inset by `pad`. The
/// focused window's glass casts its own shadow, wider than the transparent room
/// around the card, so without the clip it is cut into a grey box. The fixed
/// appearance stops the glass turning light over white windows on its own.
#[cfg(target_os = "macos")]
fn hold_sheet(window: &tauri::WebviewWindow, pad: f64, radius: f64, dark: bool) {
    use objc2_app_kit::{
        NSAppearance, NSAppearanceCustomization, NSAppearanceNameAqua, NSAppearanceNameDarkAqua,
        NSAutoresizingMaskOptions, NSView, NSWindowOrderingMode,
    };

    let Some(mtm) = objc2::MainThreadMarker::new() else {
        return;
    };
    let Some(view) = content_view(window) else {
        return;
    };
    let Some(sheet) = EFFECT_TAGS.iter().find_map(|tag| view.viewWithTag(*tag)) else {
        return;
    };
    let holder = NSView::initWithFrame(mtm.alloc(), sheet_frame(view, pad));
    holder.setAutoresizingMask(
        NSAutoresizingMaskOptions::ViewWidthSizable | NSAutoresizingMaskOptions::ViewHeightSizable,
    );
    holder.setWantsLayer(true);
    if let Some(layer) = holder.layer() {
        layer.setCornerRadius(radius.max(0.0));
        layer.setMasksToBounds(true);
    }
    let name = unsafe {
        if dark {
            NSAppearanceNameDarkAqua
        } else {
            NSAppearanceNameAqua
        }
    };
    sheet.setAppearance(NSAppearance::appearanceNamed(name).as_deref());
    sheet.removeFromSuperview();
    sheet.setFrame(holder.bounds());
    holder.addSubview(&sheet);
    view.addSubview_positioned_relativeTo(&holder, NSWindowOrderingMode::Below, None);
}

/// Refits a sheet already built for the same look, so taking focus does not
/// rebuild the glass and make it flicker. False means it has to be built.
#[cfg(target_os = "macos")]
fn refit_sheet(window: &tauri::WebviewWindow, pad: f64, look: &(String, bool, f64)) -> bool {
    let same = SHEET
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .as_ref()
        == Some(look);
    if !same {
        return false;
    }
    let Some(view) = content_view(window) else {
        return false;
    };
    let Some(sheet) = EFFECT_TAGS.iter().find_map(|tag| view.viewWithTag(*tag)) else {
        return false;
    };
    let Some(holder) = (unsafe { sheet.superview() }) else {
        return false;
    };
    if std::ptr::eq(&*holder, view) {
        return false;
    }
    holder.setFrame(sheet_frame(view, pad));
    sheet.setFrame(holder.bounds());
    true
}

/// Sheets shorter than this (tab and quick card) use the fixed frosted material.
/// Liquid Glass turns small pieces light over white windows whatever appearance
/// is set, which washes out the white text.
#[cfg(target_os = "macos")]
const LIQUID_MIN_HEIGHT: f64 = 440.0;

/// Clear and Island draw their own CSS pill with no native sheet behind them.
/// Blur/Acrylic/Mica apply native glass/vibrancy inset by `PAD` so no halo
/// leaks past the rounded card. A hidden widget is ordered out completely.
#[cfg(target_os = "macos")]
fn finish_window(window: &tauri::WebviewWindow) {
    use window_vibrancy::{
        LiquidGlassOptions, NSGlassEffectViewStyle, NSVisualEffectMaterial, NSVisualEffectState,
        apply_liquid_glass, apply_vibrancy,
    };

    let _ = window.set_shadow(false);
    configure_macos_window(window);
    let clip = CLIP
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .clone();
    if let Some(ref item) = clip {
        if item.is_edge {
            remember_reveal_rect(window, &item.dock);
        }
    }
    let shown = WIDGET_SHOWN.load(Ordering::SeqCst);
    // Island is graphite glass: it always blurs the desktop behind it, so text
    // stays legible over busy windows. The native view takes the pill's radius.
    let sheet = clip
        .as_ref()
        .filter(|clip| shown && (clip.flat || clip.material != "clear"));
    let look = sheet.map(|clip| {
        let material = if clip.height < LIQUID_MIN_HEIGHT {
            "frosted".to_string()
        } else {
            clip.material.clone()
        };
        (material, clip.dark || clip.flat, clip.radius)
    });
    let kept = match (sheet, &look) {
        (Some(clip), Some(look)) => refit_sheet(window, clip.pad, look),
        _ => false,
    };
    if !kept {
        clear_sheet(window);
    }
    clear_native_window(window);
    if !shown {
        if let Some(ns) = ns_window(window) {
            ns.setIgnoresMouseEvents(true);
            if EDGE_HINT.load(Ordering::SeqCst) {
                // Glass is already cleared, so only the CSS edge line paints.
                ns.setAlphaValue(1.0);
                ns.orderFrontRegardless();
            } else {
                ns.setAlphaValue(0.0);
                ns.orderOut(None);
            }
        }
        return;
    }
    if let Some(ns) = ns_window(window) {
        ns.setIgnoresMouseEvents(false);
    }
    if let (Some(clip), Some(look), false) = (sheet, look, kept) {
        let radius = (clip.radius > 0.0).then_some(clip.radius);
        let mut options = LiquidGlassOptions::new(NSGlassEffectViewStyle::Regular).opaque(false);
        if let Some(radius) = radius {
            options = options.radius(radius);
        }
        let frosted = look.0 == "frosted";
        if frosted || apply_liquid_glass(window, options).is_err() {
            let vibrancy = if !frosted && clip.material == "acrylic" {
                NSVisualEffectMaterial::HudWindow
            } else {
                NSVisualEffectMaterial::UnderWindowBackground
            };
            let _ = apply_vibrancy(window, vibrancy, Some(NSVisualEffectState::Active), radius);
        }
        hold_sheet(window, clip.pad, clip.radius, look.1);
        *SHEET.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(look);
    }
    if let Some(ns) = ns_window(window) {
        ns.setAlphaValue(1.0);
        ns.orderFrontRegardless();
    }
}

#[cfg(target_os = "windows")]
fn host_hwnd(window: &tauri::WebviewWindow) -> Option<windows::Win32::Foundation::HWND> {
    use windows::Win32::UI::WindowsAndMessaging::{GA_ROOT, GetAncestor};

    let hwnd = window.hwnd().ok()?;
    let root = unsafe { GetAncestor(hwnd, GA_ROOT) };
    if root.is_invalid() {
        Some(hwnd)
    } else {
        Some(root)
    }
}

#[cfg(target_os = "windows")]
fn set_backdrop(hwnd: windows::Win32::Foundation::HWND, kind: u32) {
    use windows::Win32::Graphics::Dwm::{DWMWA_SYSTEMBACKDROP_TYPE, DwmSetWindowAttribute};

    unsafe {
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_SYSTEMBACKDROP_TYPE,
            &kind as *const _ as *const _,
            std::mem::size_of_val(&kind) as u32,
        );
    }
}

#[cfg(target_os = "windows")]
fn set_accent(hwnd: windows::Win32::Foundation::HWND, state: u32, color: u32) {
    use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
    use windows::core::s;

    #[repr(C)]
    struct AccentPolicy {
        state: u32,
        flags: u32,
        color: u32,
        animation: u32,
    }
    #[repr(C)]
    struct CompositionData {
        attrib: u32,
        data: *mut std::ffi::c_void,
        size: usize,
    }

    unsafe {
        let Ok(module) = LoadLibraryW(windows::core::w!("user32.dll")) else {
            return;
        };
        let Some(raw) = GetProcAddress(module, s!("SetWindowCompositionAttribute")) else {
            return;
        };
        type SetWca = unsafe extern "system" fn(
            windows::Win32::Foundation::HWND,
            *mut CompositionData,
        ) -> i32;
        let set_wca: SetWca = std::mem::transmute(raw);
        // Flag 2 tints blur. Acrylic shows a hard edge when that flag is set.
        let mut policy = AccentPolicy {
            state,
            flags: 0,
            color,
            animation: 0,
        };
        let mut data = CompositionData {
            attrib: 19,
            data: &mut policy as *mut _ as *mut _,
            size: std::mem::size_of::<AccentPolicy>(),
        };
        let _ = set_wca(hwnd, &mut data);
    }
}

/// Drops the outer pixel. It is inside the transparent padding, so the pill
/// stays put, and the straight line along the screen edge goes away.
#[cfg(target_os = "windows")]
fn clip_outer_pixel(
    window: &tauri::WebviewWindow,
    hwnd: windows::Win32::Foundation::HWND,
    clip: &Clip,
) {
    use windows::Win32::Graphics::Gdi::{CreateRectRgn, SetWindowRgn};

    let scale = window.scale_factor().unwrap_or(1.0).max(1.0);
    let want_w = (clip.width * scale).round() as i32;
    let want_h = (clip.height * scale).round() as i32;
    let (width, height) = match window.outer_size() {
        Ok(size)
            if (size.width as i32 - want_w).abs() <= 8
                && (size.height as i32 - want_h).abs() <= 8 =>
        {
            (size.width as i32, size.height as i32)
        }
        _ => (want_w, want_h),
    };
    let inset = scale.round().max(1.0) as i32;
    if width <= inset * 2 || height <= inset * 2 {
        return;
    }
    unsafe {
        let region = CreateRectRgn(inset, inset, width - inset, height - inset);
        if region.is_invalid() {
            return;
        }
        // SetWindowRgn takes ownership of the region.
        let _ = SetWindowRgn(hwnd, Some(region), true);
    }
}

#[cfg(target_os = "windows")]
fn clear_window_region(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::Graphics::Gdi::SetWindowRgn;

    unsafe {
        let _ = SetWindowRgn(hwnd, None, true);
    }
}

/// Same trick the window used at creation: an empty blur region keeps the
/// frame transparent, so no rectangular sheet is left behind.
#[cfg(target_os = "windows")]
fn set_empty_blur(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::Graphics::Dwm::{
        DWM_BB_BLURREGION, DWM_BB_ENABLE, DWM_BLURBEHIND, DwmEnableBlurBehindWindow,
    };
    use windows::Win32::Graphics::Gdi::{CreateRectRgn, DeleteObject, HGDIOBJ};

    unsafe {
        let region = CreateRectRgn(0, 0, -1, -1);
        if region.is_invalid() {
            return;
        }
        let behind = DWM_BLURBEHIND {
            dwFlags: DWM_BB_ENABLE | DWM_BB_BLURREGION,
            fEnable: true.into(),
            hRgnBlur: region,
            fTransitionOnMaximized: false.into(),
        };
        let _ = DwmEnableBlurBehindWindow(hwnd, &behind);
        let _ = DeleteObject(HGDIOBJ(region.0 as *mut core::ffi::c_void));
    }
    release_blur_region();
}

#[cfg(target_os = "windows")]
fn set_rounded_blur(
    window: &tauri::WebviewWindow,
    hwnd: windows::Win32::Foundation::HWND,
    clip: &Clip,
) {
    use windows::Win32::Graphics::Dwm::{
        DWM_BB_BLURREGION, DWM_BB_ENABLE, DWM_BLURBEHIND, DwmEnableBlurBehindWindow,
    };
    use windows::Win32::Graphics::Gdi::CreateRoundRectRgn;

    let scale = window.scale_factor().unwrap_or(1.0);
    let want_w = (clip.width * scale).round() as i32;
    let want_h = (clip.height * scale).round() as i32;
    let (width, height) = match window.outer_size() {
        Ok(size)
            if (size.width as i32 - want_w).abs() <= 8
                && (size.height as i32 - want_h).abs() <= 8 =>
        {
            (size.width as i32, size.height as i32)
        }
        _ => (want_w, want_h),
    };
    let pad = (clip.pad * scale).round() as i32;
    let diameter = ((clip.radius * 2.0 * scale).round() as i32).max(2);
    let right = (width - pad).max(pad + 2);
    let bottom = (height - pad).max(pad + 2);
    unsafe {
        let region = CreateRoundRectRgn(pad, pad, right + 1, bottom + 1, diameter, diameter);
        if region.is_invalid() {
            return;
        }
        let behind = DWM_BLURBEHIND {
            dwFlags: DWM_BB_ENABLE | DWM_BB_BLURREGION,
            fEnable: true.into(),
            hRgnBlur: region,
            fTransitionOnMaximized: false.into(),
        };
        let _ = DwmEnableBlurBehindWindow(hwnd, &behind);
        remember_blur_region(region.0 as isize);
    }
}

#[cfg(target_os = "windows")]
fn remember_blur_region(next: isize) {
    use windows::Win32::Graphics::Gdi::{DeleteObject, HGDIOBJ};

    let mut slot = BLUR_REGION
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let old = std::mem::replace(&mut *slot, next);
    if old != 0 && old != next {
        unsafe {
            let _ = DeleteObject(HGDIOBJ(old as *mut core::ffi::c_void));
        }
    }
}

#[cfg(target_os = "windows")]
fn release_blur_region() {
    remember_blur_region(0);
}

#[cfg(not(debug_assertions))]
fn show_main(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    let _ = app.emit("tray-action", "show");
}

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Hiện / Ẩn", true, None::<&str>)?;
    let expand = MenuItem::with_id(app, "expand", "Mở rộng", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Cài đặt", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Thoát", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &expand, &settings, &quit])?;
    let icon = app
        .default_window_icon()
        .cloned()
        .ok_or_else(|| tauri::Error::AssetNotFound("window icon".into()))?;

    TrayIconBuilder::with_id("main-tray")
        .icon(icon)
        .tooltip("Glass Daily")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "quit" => app.exit(0),
            "show" => {
                let _ = app.emit("tray-action", "toggle-visibility");
            }
            "expand" => {
                let _ = app.emit("tray-action", "expand");
            }
            "settings" => {
                let _ = app.emit("tray-action", "settings");
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let _ = tray.app_handle().emit("tray-action", "toggle-visibility");
            }
        })
        .build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let _ = STARTED.set(Instant::now());

    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());

    // Dev restarts would fight a second process, so the mutex is release-only.
    #[cfg(not(debug_assertions))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        show_main(app);
    }));

    builder
        .invoke_handler(tauri::generate_handler![
            startup_elapsed_ms,
            place_window,
            hide_caption,
            set_hot_zone,
            set_widget_visible,
            set_edge_hint
        ])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            {
                app.set_activation_policy(tauri::ActivationPolicy::Accessory);
                allow_background_cursor();
            }
            setup_tray(app)?;
            #[cfg(any(target_os = "windows", target_os = "macos"))]
            watch_hot_zone(app.handle().clone());
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_decorations(false);
                let _ = window.set_shadow(false);
                let _ = window.set_always_on_top(true);
                #[cfg(target_os = "windows")]
                {
                    finish_window(&window);
                    let watched = window.clone();
                    window.on_window_event(move |event| {
                        if matches!(event, tauri::WindowEvent::Focused(true)) {
                            finish_window(&watched);
                        }
                    });
                }
                #[cfg(target_os = "macos")]
                {
                    schedule_macos_finish(&window);
                    follow_active_space(window.clone());
                    let watched = window.clone();
                    window.on_window_event(move |event| {
                        if matches!(event, tauri::WindowEvent::Focused(true)) {
                            schedule_macos_finish(&watched);
                        }
                    });
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::{edge_strip_zone, fullscreen_on, reach_open_top};

    #[test]
    fn left_strip_hugs_bezel_and_clears_traffic_lights() {
        let [x, y, w, h] = edge_strip_zone(0, 100, 112, 256, 2.0, "left");
        assert!(x <= 0 && x + w <= 10, "stays within 5pt of the left bezel");
        assert!(
            y == 100 && h == 256,
            "matches the edge tab height below the menu bar"
        );
        assert!(
            x + w < 28,
            "does not overlap macOS traffic-light buttons at x >= 14pt"
        );
    }

    #[test]
    fn right_strip_hugs_right_bezel() {
        let [x, y, w, h] = edge_strip_zone(2912, 100, 112, 256, 2.0, "right");
        assert!(
            x <= 3024 && x + w >= 3024,
            "straddles the right screen edge"
        );
        assert!(w <= 20, "stays a thin strip on the right bezel");
        assert_eq!((y, h), (100, 256));
    }

    #[test]
    fn fullscreen_corner_reaches_screen_top() {
        let strip = edge_strip_zone(0, 100, 112, 256, 2.0, "left");
        let open = [[0, 3024, 0, 192]];
        let [x, y, w, h] = reach_open_top(strip, &open);
        assert_eq!((x, w), (strip[0], strip[2]), "stays a thin bezel strip");
        assert_eq!(y, 0, "the top-left corner pixel is inside the zone");
        assert_eq!(y + h, 100 + 256, "still ends at the bottom of the tab");
    }

    #[test]
    fn corner_stays_clear_while_menu_bar_shows() {
        let strip = edge_strip_zone(0, 100, 112, 256, 2.0, "left");
        assert_eq!(reach_open_top(strip, &[]), strip);
    }

    #[test]
    fn bottom_tab_and_other_screens_are_left_alone() {
        let bottom = edge_strip_zone(0, 1600, 112, 256, 2.0, "left");
        assert_eq!(reach_open_top(bottom, &[[0, 3024, 0, 192]]), bottom);
        let second = edge_strip_zone(3024, 100, 112, 256, 2.0, "left");
        assert_eq!(reach_open_top(second, &[[3024, 6048, 0, 192]])[1], 0);
        assert_eq!(reach_open_top(second, &[[-3024, 0, 0, 192]]), second);
    }

    const SCREEN: [f64; 4] = [0.0, 0.0, 1440.0, 900.0];

    #[test]
    fn fullscreen_window_or_its_hidden_title_bar_counts() {
        let screens = [SCREEN];
        assert!(fullscreen_on(SCREEN, &[[0.0, 0.0, 1440.0, 900.0]], &screens));
        assert!(fullscreen_on(SCREEN, &[[0.0, -32.0, 1440.0, 32.0]], &screens));
    }

    #[test]
    fn normal_and_zoomed_windows_do_not_count() {
        let screens = [SCREEN];
        let zoomed = [0.0, 30.0, 1440.0, 870.0];
        let small = [100.0, 60.0, 800.0, 600.0];
        assert!(!fullscreen_on(SCREEN, &[zoomed, small], &screens));
    }

    #[test]
    fn window_on_a_display_stacked_above_is_not_a_title_bar() {
        let above = [0.0, -900.0, 1440.0, 900.0];
        let screens = [SCREEN, above];
        assert!(!fullscreen_on(SCREEN, &[above], &screens));
    }
}
