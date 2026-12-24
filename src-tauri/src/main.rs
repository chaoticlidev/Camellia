// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

/**
 * Camellia Tauri backend.
 *
 * Provides native SQLite storage via rusqlite, local Whisper
 * transcription, journal/RSS file services, backup export/import,
 * desktop notifications, and a system-tray icon. Data lives in the
 * resolved data directory (see db::resolve_data_dir): by default the
 * Tauri app-data dir + `data/`, overridable for cloud-folder sync via
 * the CAMELLIA_DATA_DIR environment variable (docs/SYNC_SETUP.md).
 *
 * To build and run:
 *   1. Install Rust: https://rustup.rs/
 *   2. Install Tauri CLI: npm install -D @tauri-apps/cli@^2
 *   3. Run: npm run tauri:dev
 */

mod db;
mod rss_reader;
mod sync;
mod voice;

use db::{init_database, query, execute, export_db, clear_data};
use rss_reader::fetch_rss_feed;
use sync::{export_backup_zip, get_data_dir, import_backup_zip};
use voice::{
    delete_journal_file, download_whisper_model, read_journal_file, save_journal_audio,
    save_journal_markdown, transcribe_audio, whisper_model_status,
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{TrayIconBuilder, TrayIconEvent},
    Manager,
};

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            // Initialize database
            let db_state = init_database(app.handle())
                .expect("Failed to initialize database");
            app.manage(db_state);

            // System tray (Phase 11): Show Camellia / Quit menu; clicking
            // the tray icon shows and focuses the main window.
            let show_item = MenuItem::with_id(app, "show", "Show Camellia", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;
            TrayIconBuilder::new()
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { .. } = event {
                        show_main_window(tray.app_handle());
                    }
                })
                .build(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            query,
            execute,
            export_db,
            clear_data,
            transcribe_audio,
            whisper_model_status,
            download_whisper_model,
            save_journal_audio,
            save_journal_markdown,
            read_journal_file,
            delete_journal_file,
            fetch_rss_feed,
            export_backup_zip,
            import_backup_zip,
            get_data_dir,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
