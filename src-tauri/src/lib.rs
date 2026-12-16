//! The desktop shell for Marrow & Tithe: one window showing the game's single HTML file, and a few
//! commands so the game keeps its company, settings and Hall as files on disk (where Steam Cloud can
//! carry them) instead of in the webview's storage. With the `steam` feature it also reports achievements.

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use tauri::Manager;

/// Storage keys the game uses all start with this; each becomes one file in the saves folder.
const PREFIX: &str = "marrow-and-tithe/";

/// The saves folder: `<app data>/saves`, made on first use.
fn saves_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("saves");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// `marrow-and-tithe/save-v5` → `save-v5.json`. Anything else, or anything that could leave the folder, is refused.
fn file_for(key: &str) -> Result<String, String> {
    let name = key.strip_prefix(PREFIX).ok_or("not a game key")?;
    if name.is_empty() || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("bad key".into());
    }
    Ok(format!("{name}.json"))
}

/// Every key the game has written, with its text, to fill the webview's storage at start-up.
#[tauri::command]
fn load_all(app: tauri::AppHandle) -> Result<HashMap<String, String>, String> {
    let dir = saves_dir(&app)?;
    let mut out = HashMap::new();
    for entry in fs::read_dir(&dir).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        let (Some(stem), Some("json")) = (path.file_stem().and_then(|s| s.to_str()), path.extension().and_then(|s| s.to_str())) else { continue };
        if let Ok(text) = fs::read_to_string(&path) {
            out.insert(format!("{PREFIX}{stem}"), text);
        }
    }
    Ok(out)
}

/// Write one key: to a temporary file first, then renamed over the old one, so a crash never leaves half a save.
#[tauri::command]
fn save_key(app: tauri::AppHandle, key: String, value: String) -> Result<(), String> {
    let dir = saves_dir(&app)?;
    let file = dir.join(file_for(&key)?);
    let tmp = file.with_extension("json.tmp");
    fs::write(&tmp, value).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &file).map_err(|e| e.to_string())
}

#[tauri::command]
fn remove_key(app: tauri::AppHandle, key: String) -> Result<(), String> {
    let file = saves_dir(&app)?.join(file_for(&key)?);
    match fs::remove_file(file) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

/// Open the saves folder in the system's file browser.
#[tauri::command]
fn open_saves_folder(app: tauri::AppHandle) -> Result<(), String> {
    let dir = saves_dir(&app)?;
    #[cfg(target_os = "windows")]
    let cmd = "explorer";
    #[cfg(target_os = "macos")]
    let cmd = "open";
    #[cfg(all(unix, not(target_os = "macos")))]
    let cmd = "xdg-open";
    std::process::Command::new(cmd).arg(dir).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Fullscreen on or off for the game's window; returns whether it is fullscreen now.
#[tauri::command]
fn toggle_fullscreen(window: tauri::WebviewWindow) -> Result<bool, String> {
    let on = !window.is_fullscreen().map_err(|e| e.to_string())?;
    window.set_fullscreen(on).map_err(|e| e.to_string())?;
    Ok(on)
}

/// A window of a chosen size (logical pixels), out of fullscreen and centred on its screen.
#[tauri::command]
fn set_window_size(window: tauri::WebviewWindow, width: f64, height: f64) -> Result<(), String> {
    window.set_fullscreen(false).map_err(|e| e.to_string())?;
    window.unmaximize().map_err(|e| e.to_string())?;
    window.set_size(tauri::LogicalSize::new(width, height)).map_err(|e| e.to_string())?;
    window.center().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn is_fullscreen(window: tauri::WebviewWindow) -> bool {
    window.is_fullscreen().unwrap_or(false)
}

/// Quit to the desktop (the game saves as it goes, so there is nothing to write first).
#[tauri::command]
fn quit(app: tauri::AppHandle) {
    app.exit(0);
}

/// Where the saves are, for the Settings page.
#[tauri::command]
fn saves_path(app: tauri::AppHandle) -> Result<String, String> {
    Ok(saves_dir(&app)?.display().to_string())
}

#[cfg(feature = "steam")]
mod steam {
    use std::sync::Mutex;
    pub struct Steam(pub Mutex<Option<steamworks::Client>>);

    /// Start Steam on a thread of its own, which keeps Steam's callbacks running (they must run regularly
    /// for stats to be stored and the overlay to work); the client comes back to be shared.
    pub fn start() -> Steam {
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || match steamworks::Client::init() {
            Ok((client, single)) => {
                let _ = tx.send(Some(client));
                loop {
                    single.run_callbacks();
                    std::thread::sleep(std::time::Duration::from_millis(100));
                }
            }
            Err(_) => {
                let _ = tx.send(None);
            }
        });
        Steam(Mutex::new(rx.recv().ok().flatten()))
    }

    pub fn unlock(state: &Steam, id: &str) -> bool {
        let guard = state.0.lock().unwrap();
        let Some(client) = guard.as_ref() else { return false };
        let stats = client.user_stats();
        let ach = stats.achievement(id);
        if ach.get().unwrap_or(false) {
            return true;
        }
        ach.set().is_ok() && stats.store_stats().is_ok()
    }
}

/// Report an achievement to Steam. Without Steam (or in the web build) nothing happens and it says so.
#[tauri::command]
#[allow(unused_variables)]
fn unlock_achievement(app: tauri::AppHandle, id: String) -> bool {
    #[cfg(feature = "steam")]
    {
        return steam::unlock(&app.state::<steam::Steam>(), &id);
    }
    #[cfg(not(feature = "steam"))]
    false
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_window_state::Builder::default().build());
    #[cfg(feature = "steam")]
    let builder = builder.manage(steam::start());
    builder
        .invoke_handler(tauri::generate_handler![load_all, save_key, remove_key, saves_path, open_saves_folder, toggle_fullscreen, set_window_size, is_fullscreen, quit, unlock_achievement])
        .run(tauri::generate_context!())
        .expect("error while running Marrow & Tithe");
}

#[cfg(test)]
mod tests {
    use super::file_for;

    #[test]
    fn keys_map_to_plain_files_only() {
        assert_eq!(file_for("marrow-and-tithe/save-v5").unwrap(), "save-v5.json");
        assert_eq!(file_for("marrow-and-tithe/hall").unwrap(), "hall.json");
        assert!(file_for("other/key").is_err());
        assert!(file_for("marrow-and-tithe/../x").is_err());
        assert!(file_for("marrow-and-tithe/").is_err());
    }
}
