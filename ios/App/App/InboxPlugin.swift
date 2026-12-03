import Foundation
import Capacitor

/// 受け取り箱（共有シートで受け取ったもの）を画面に渡すプラグイン。画面からは Capacitor.Plugins.Inbox で使う（ビルドなしの画面には registerPlugin がない）。
@objc(InboxPlugin)
public class InboxPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "InboxPlugin"
    public let jsName = "Inbox"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "list", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
    ]

    /// 受け取ったものの一覧（新しい順）。写真は path（端末の中の場所）つきで返す
    @objc func list(_ call: CAPPluginCall) {
        let items: [[String: Any]] = Inbox.list().map { item in
            let dir = Inbox.folder(item.id)
            var out: [String: Any] = [
                "id": item.id,
                "createdAt": item.createdAt,
                "urls": item.urls,
                "texts": item.texts,
                "vcards": item.vcards,
                "types": item.types,
            ]
            out["places"] = (item.places ?? []).map { p -> [String: Any] in
                var d: [String: Any] = ["latitude": p.latitude, "longitude": p.longitude]
                if let v = p.name { d["name"] = v }
                if let v = p.address { d["address"] = v }
                if let v = p.url { d["url"] = v }
                return d
            }
            out["images"] = item.images.map { image -> [String: Any] in
                var d: [String: Any] = [
                    "file": image.file,
                    "width": image.width,
                    "height": image.height,
                    "path": dir.appendingPathComponent(image.file).path,
                ]
                if let v = image.takenAt { d["takenAt"] = v }
                if let v = image.latitude { d["latitude"] = v }
                if let v = image.longitude { d["longitude"] = v }
                return d
            }
            return out
        }
        // appGroup：共有シートの部品と同じフォルダ（App Group）を使えているか。false なら、署名か設定のまちがい
        let shared = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Inbox.appGroup) != nil
        // trace：共有シートの部品がどこまで進んだかの記録（Phase 0 の確かめ用）
        call.resolve(["items": items, "appGroup": shared, "trace": Inbox.readTrace()])
    }

    /// 1件を消す（書き終わったら、または「捨てる」を押したら）
    @objc func remove(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), !id.isEmpty else {
            call.reject("id がありません")
            return
        }
        do {
            try Inbox.remove(id)
            call.resolve()
        } catch {
            call.reject(error.localizedDescription)
        }
    }
}
