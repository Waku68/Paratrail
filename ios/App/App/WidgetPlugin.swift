import Foundation
import Capacitor
import WidgetKit

/// ホーム画面のウィジェットの棚に書く（Shared/WidgetShelf.swift）。画面からは www/js/native.js の widgetShelf を通して使う。
/// 中身（まとめと写真）は画面の側が作って渡す。ここは置いて、ウィジェットに描きなおさせるだけ。
/// まとめや写真の中身はログに出さない。
@objc(WidgetPlugin)
public class WidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetPlugin"
    public let jsName = "Widget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "files", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "put", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
    ]
    private let queue = DispatchQueue(label: "paratrail.widget")

    /// { files: 今置いてある写真の名前 }
    @objc func files(_ call: CAPPluginCall) {
        queue.async {
            let names = (try? FileManager.default.contentsOfDirectory(atPath: WidgetShelf.photosDir().path)) ?? []
            call.resolve(["files": names.filter(WidgetShelf.validName)])
        }
    }

    /// name：写真のファイル名、data：JPEG（base64）
    @objc func put(_ call: CAPPluginCall) {
        let name = call.getString("name") ?? ""
        guard let url = WidgetShelf.photoURL(name) else { call.reject("名前がおかしい", "BAD_NAME"); return }
        guard let data = Data(base64Encoded: call.getString("data") ?? "") else { call.reject("写真が読めない", "BAD_DATA"); return }
        queue.async {
            do {
                try FileManager.default.createDirectory(at: WidgetShelf.photosDir(), withIntermediateDirectories: true)
                try data.write(to: url, options: .atomic)
                call.resolve()
            } catch {
                call.reject(error.localizedDescription, "FAILED", error)
            }
        }
    }

    /// json：まとめ（文字のまま）、keep：残す写真の名前（ほかの写真は消す）。書いたらウィジェットを描きなおす
    @objc func save(_ call: CAPPluginCall) {
        guard let json = call.getString("json"), let data = json.data(using: .utf8),
              (try? JSONDecoder().decode(WidgetShelf.Contents.self, from: data)) != nil else {
            call.reject("まとめが読めない", "BAD_DATA"); return
        }
        let keep = Set((call.getArray("keep") as? [String]) ?? [])
        queue.async {
            do {
                let fm = FileManager.default
                try fm.createDirectory(at: WidgetShelf.root(), withIntermediateDirectories: true)
                try data.write(to: WidgetShelf.dataURL(), options: .atomic)
                for name in (try? fm.contentsOfDirectory(atPath: WidgetShelf.photosDir().path)) ?? [] where !keep.contains(name) {
                    try? fm.removeItem(at: WidgetShelf.photosDir().appendingPathComponent(name))
                }
                WidgetCenter.shared.reloadAllTimelines()
                call.resolve()
            } catch {
                call.reject(error.localizedDescription, "FAILED", error)
            }
        }
    }

    /// 全部消す（ログアウト・退会）。ウィジェットは「アプリを開いてください」の表示になる
    @objc func clear(_ call: CAPPluginCall) {
        queue.async {
            try? FileManager.default.removeItem(at: WidgetShelf.root())
            WidgetCenter.shared.reloadAllTimelines()
            call.resolve()
        }
    }
}
