import Foundation
import Capacitor
import WidgetKit

/// ウィジェットに渡すものを App Group に置くプラグイン。画面からは www/js/native.js の widgets を通して使う。
/// 中身（日数・記念日の文・写真）はログに出さない。
@objc(WidgetsPlugin)
public class WidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetsPlugin"
    public let jsName = "Widgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "files", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "put", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "turn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
    ]

    private func names() -> [String] {
        guard let dir = WidgetStore.photos() else { return [] }
        return (try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []
    }

    /// もう置いてある写真の名前
    @objc func files(_ call: CAPPluginCall) {
        call.resolve(["files": names()])
    }

    /// file：写真の名前、data：JPEG を base64 にしたもの
    @objc func put(_ call: CAPPluginCall) {
        guard let dir = WidgetStore.photos() else {
            call.reject("App Group が使えません", "NO_GROUP")
            return
        }
        guard let url = WidgetStore.photo(call.getString("file") ?? ""),
              let data = Data(base64Encoded: call.getString("data") ?? ""), !data.isEmpty else {
            call.reject("写真がありません", "BAD_PHOTO")
            return
        }
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try data.write(to: url, options: .atomic)
            call.resolve()
        } catch {
            call.reject(error.localizedDescription, "FAILED", error)
        }
    }

    /// summary：まとめ（JSON の文字）、keep：使っている写真の名前。ほかの写真は消して、ウィジェットを描きなおす
    @objc func save(_ call: CAPPluginCall) {
        guard let root = WidgetStore.root(), let url = WidgetStore.summaryURL() else {
            call.reject("App Group が使えません", "NO_GROUP")
            return
        }
        guard let data = call.getString("summary")?.data(using: .utf8),
              (try? JSONDecoder().decode(WidgetStore.Summary.self, from: data)) != nil else {
            call.reject("まとめを読めません", "BAD_SUMMARY")
            return
        }
        do {
            try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
            try data.write(to: url, options: .atomic)
        } catch {
            call.reject(error.localizedDescription, "FAILED", error)
            return
        }
        let keep = Set((call.getArray("keep") ?? []).compactMap { $0 as? String })
        for name in names() where !keep.contains(name) {
            if let old = WidgetStore.photos()?.appendingPathComponent(name) { try? FileManager.default.removeItem(at: old) }
        }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    /// ランダムの写真を次の組にする（アプリを開いたとき）。まだ何も置いていなければ、何もしない
    @objc func turn(_ call: CAPPluginCall) {
        guard let url = WidgetStore.summaryURL(), FileManager.default.fileExists(atPath: url.path) else { call.resolve(); return }
        do { try WidgetStore.countOpened() } catch {
            call.reject(error.localizedDescription, "FAILED", error)
            return
        }
        WidgetCenter.shared.reloadTimelines(ofKind: "Photo")
        call.resolve()
    }

    /// 全部消す（サインアウト・解除・退会）。ウィジェットは空の表示になる
    @objc func clear(_ call: CAPPluginCall) {
        if let root = WidgetStore.root(), FileManager.default.fileExists(atPath: root.path) {
            do { try FileManager.default.removeItem(at: root) } catch {
                call.reject(error.localizedDescription, "FAILED", error)
                return
            }
        }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}
