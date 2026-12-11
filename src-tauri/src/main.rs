// Windows-App des Familienkalenders: lädt die veröffentlichte Web-App (Updates kommen automatisch, wie bei Android).
// Dazu: Symbol neben der Uhr, Schließen = im Hintergrund weiterlaufen (Erinnerungen kommen weiter), Start mit Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, WindowEvent};

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// Aus dem Microsoft Store installiert (MSIX)? Dort liegt die App unter …\WindowsApps\…
fn store_install() -> bool {
    std::env::current_exe()
        .map(|p| p.to_string_lossy().to_lowercase().contains("\\windowsapps\\"))
        .unwrap_or(false)
}

fn main() {
    let store = store_install();
    tauri::Builder::default()
        // Der Web-App mitteilen, dass sie als Store-App läuft (Autostart dann über die Windows-Einstellungen)
        .on_page_load(move |webview, payload| {
            if store && payload.event() == tauri::webview::PageLoadEvent::Finished {
                let _ = webview.eval("window.__FK_STORE__ = true;");
            }
        })
        // Zweiter Start (z. B. Doppelklick aufs Symbol): vorhandenes Fenster zeigen statt eine zweite App zu öffnen
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--hidden"]),
        ))
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Familienkalender öffnen", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Beenden", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            let mut tray = TrayIconBuilder::with_id("main")
                .tooltip("Familienkalender")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;
            // Beim Windows-Start im Hintergrund starten (nur Symbol neben der Uhr)
            if std::env::args().any(|a| a == "--hidden") {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.hide();
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Schließen = ausblenden: die App läuft weiter, damit Erinnerungen ankommen
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .run(tauri::generate_context!())
        .expect("Familienkalender konnte nicht gestartet werden");
}
