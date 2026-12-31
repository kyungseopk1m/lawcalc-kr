mod commands;
mod error;

pub use error::Error;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    // macOS 기본 종료 메뉴는 창 닫기 요청 없이 앱을 종료한다.
    // 메뉴와 ⌘Q도 빨간 닫기 버튼과 같은 미저장 확인을 거치게 한다.
    #[cfg(target_os = "macos")]
    let builder = builder
        .menu(|app| {
            use tauri::menu::{Menu, MenuItem, MenuItemKind, PredefinedMenuItem};
            let menu = Menu::default(app)?;
            let quit_label = PredefinedMenuItem::quit(app, None)?.text()?;
            if let Some(MenuItemKind::Submenu(main)) = menu.items()?.first() {
                for (index, item) in main.items()?.iter().enumerate() {
                    if let MenuItemKind::Predefined(predefined) = item {
                        if predefined.text()? == quit_label {
                            let quit = MenuItem::with_id(
                                app,
                                "quit-with-confirmation",
                                "LawCalc Korea 종료",
                                true,
                                Some("Cmd+Q"),
                            )?;
                            main.remove_at(index)?;
                            main.insert(&quit, index)?;
                            break;
                        }
                    }
                }
            }
            Ok(menu)
        })
        .on_menu_event(|app, event| {
            use tauri::Manager;
            if event.id().as_ref() == "quit-with-confirmation" {
                if let Some(window) = app.get_webview_window("main") {
                    if let Err(err) = window.close() {
                        eprintln!("창을 닫지 못했습니다. {err}");
                    }
                }
            }
        });

    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            commands::pdf::export_pdf,
            commands::pdf::export_inheritance_pdf,
            commands::pdf::export_litigation_cost_pdf,
            commands::pdf::export_compensation_pdf,
            commands::pdf::export_compensation_death_pdf,
            commands::pdf::export_appropriation_pdf,
            commands::csv::export_csv,
            commands::csv::export_inheritance_csv,
            commands::csv::export_litigation_cost_csv,
            commands::csv::export_compensation_csv,
            commands::csv::export_compensation_death_csv,
            commands::csv::export_appropriation_csv,
            commands::lcalc::save_lcalc,
            commands::lcalc::load_lcalc,
            commands::hwpx::export_hwpx,
            commands::clipboard::copy_to_clipboard,
        ])
        .run(tauri::generate_context!())
        .expect("error while running lawcalc-kr application");
}
