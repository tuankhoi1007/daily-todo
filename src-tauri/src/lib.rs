use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

#[cfg(target_os = "windows")]
static PREV_WNDPROC: OnceLock<isize> = OnceLock::new();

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
) -> Result<(), String> {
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
        // Vibrancy has to run on the AppKit main thread.
        schedule_macos_finish(&window);
        let later = window.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(60));
            schedule_macos_finish(&later);
        });
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let _ = (radius, pad, material, dark);
    Ok(())
}

/// Physical-pixel strip along the screen edge that reveals the hidden widget.
static HOT_ZONE: Mutex<Option<[i32; 4]>> = Mutex::new(None);

#[tauri::command]
fn set_hot_zone(zone: Option<[i32; 4]>) {
    *HOT_ZONE.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = zone;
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
            let zone = *HOT_ZONE.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
            let Some([x, y, w, h]) = zone else {
                inside_polls = 0;
                continue;
            };
            let Some((px, py)) = cursor_physical() else {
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
fn cursor_physical() -> Option<(i32, i32)> {
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;

    let mut point = POINT::default();
    if unsafe { GetCursorPos(&mut point) }.is_err() {
        return None;
    }
    Some((point.x, point.y))
}

/// Quartz reports the pointer from the bottom-left of the main display.
/// The hot zone uses the same top-left physical pixels as the Win32 path.
#[cfg(target_os = "macos")]
fn cursor_physical() -> Option<(i32, i32)> {
    #[repr(C)]
    struct CGPoint {
        x: f64,
        y: f64,
    }
    #[repr(C)]
    struct CGSize {
        width: f64,
        height: f64,
    }
    #[repr(C)]
    struct CGRect {
        origin: CGPoint,
        size: CGSize,
    }

    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGEventCreate(source: *mut std::ffi::c_void) -> *mut std::ffi::c_void;
        fn CGEventGetLocation(event: *mut std::ffi::c_void) -> CGPoint;
        fn CGMainDisplayID() -> u32;
        fn CGDisplayBounds(display: u32) -> CGRect;
        fn CGDisplayPixelsHigh(display: u32) -> usize;
    }
    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        fn CFRelease(cf: *const std::ffi::c_void);
    }

    unsafe {
        let event = CGEventCreate(std::ptr::null_mut());
        if event.is_null() {
            return None;
        }
        let point = CGEventGetLocation(event);
        CFRelease(event);
        let display = CGMainDisplayID();
        let bounds = CGDisplayBounds(display);
        let pixels = CGDisplayPixelsHigh(display) as f64;
        let points = bounds.size.height.max(1.0);
        let scale = pixels / points;
        let x = (point.x * scale).round() as i32;
        let y = ((points - point.y) * scale).round() as i32;
        Some((x, y))
    }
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
        DwmSetWindowAttribute, DWMNCRP_DISABLED, DWMWA_BORDER_COLOR, DWMWA_NCRENDERING_POLICY,
        DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, SetWindowTextW, GWL_STYLE,
        GWLP_WNDPROC, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
        WS_CAPTION, WS_MAXIMIZEBOX, WS_MINIMIZEBOX, WS_POPUP, WS_SYSMENU, WS_THICKFRAME,
    };

    let Some(hwnd) = host_hwnd(window) else {
        return;
    };
    let _ = window.set_title("");
    unsafe {
        let _ = SetWindowTextW(hwnd, windows::core::w!(""));
        let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
        let remove = (WS_CAPTION.0
            | WS_THICKFRAME.0
            | WS_SYSMENU.0
            | WS_MINIMIZEBOX.0
            | WS_MAXIMIZEBOX.0) as isize;
        let desired = (style & !remove) | (WS_POPUP.0 as isize);
        if desired != style {
            SetWindowLongPtrW(hwnd, GWL_STYLE, desired);
        }
        if PREV_WNDPROC.get().is_none() {
            let previous = SetWindowLongPtrW(hwnd, GWLP_WNDPROC, borderless_wndproc as *const () as isize);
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
    if let Some(clip) = clip {
        if clip.material != "clear" && clip.radius > 0.0 {
            set_rounded_blur(window, hwnd, &clip);
        } else {
            set_empty_blur(hwnd);
        }
    }
    clear_window_region(hwnd);
    strip_native_chrome(window);
}

#[cfg(target_os = "macos")]
fn schedule_macos_finish(window: &tauri::WebviewWindow) {
    let queued = window.clone();
    let _ = queued.clone().run_on_main_thread(move || finish_window(&queued));
}

/// macOS 26 uses Liquid Glass. Older releases fall back to vibrancy, and
/// clear mode on those releases stays a transparent CSS pane.
#[cfg(target_os = "macos")]
fn finish_window(window: &tauri::WebviewWindow) {
    use window_vibrancy::{
        apply_liquid_glass, apply_vibrancy, clear_liquid_glass, clear_vibrancy, LiquidGlassOptions,
        NSGlassEffectViewStyle, NSVisualEffectMaterial,
    };

    let _ = window.set_shadow(false);
    let clip = CLIP
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .clone();
    let Some(clip) = clip else {
        return;
    };
    let _ = clear_liquid_glass(window);
    let _ = clear_vibrancy(window);
    let style = match clip.material.as_str() {
        "clear" => NSGlassEffectViewStyle::Clear,
        "mica" => NSGlassEffectViewStyle::Sidebar,
        _ => NSGlassEffectViewStyle::Regular,
    };
    let mut options = LiquidGlassOptions::new(style).opaque(false);
    if clip.radius > 0.0 {
        options = options.radius(clip.radius);
    }
    if apply_liquid_glass(window, options).is_ok() {
        return;
    }
    if clip.material == "clear" {
        return;
    }
    let vibrancy = match clip.material.as_str() {
        "mica" => NSVisualEffectMaterial::Sidebar,
        "acrylic" => NSVisualEffectMaterial::HudWindow,
        _ => NSVisualEffectMaterial::UnderWindowBackground,
    };
    let radius = if clip.radius > 0.0 { Some(clip.radius) } else { None };
    let _ = apply_vibrancy(window, vibrancy, None, radius);
}

#[cfg(target_os = "windows")]
fn host_hwnd(window: &tauri::WebviewWindow) -> Option<windows::Win32::Foundation::HWND> {
    use windows::Win32::UI::WindowsAndMessaging::{GetAncestor, GA_ROOT};

    let hwnd = window.hwnd().ok()?;
    let root = unsafe { GetAncestor(hwnd, GA_ROOT) };
    if root.is_invalid() { Some(hwnd) } else { Some(root) }
}

#[cfg(target_os = "windows")]
fn set_backdrop(hwnd: windows::Win32::Foundation::HWND, kind: u32) {
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_SYSTEMBACKDROP_TYPE};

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
    use windows::core::s;
    use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};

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
    use windows::Win32::Graphics::Dwm::{DwmEnableBlurBehindWindow, DWM_BB_BLURREGION, DWM_BB_ENABLE, DWM_BLURBEHIND};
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
fn set_rounded_blur(window: &tauri::WebviewWindow, hwnd: windows::Win32::Foundation::HWND, clip: &Clip) {
    use windows::Win32::Graphics::Dwm::{DwmEnableBlurBehindWindow, DWM_BB_BLURREGION, DWM_BB_ENABLE, DWM_BLURBEHIND};
    use windows::Win32::Graphics::Gdi::CreateRoundRectRgn;

    let scale = window.scale_factor().unwrap_or(1.0);
    let want_w = (clip.width * scale).round() as i32;
    let want_h = (clip.height * scale).round() as i32;
    let (width, height) = match window.outer_size() {
        Ok(size)
            if (size.width as i32 - want_w).abs() <= 8 && (size.height as i32 - want_h).abs() <= 8 =>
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

    let mut slot = BLUR_REGION.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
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
        ));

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
            set_hot_zone
        ])
        .setup(|app| {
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
