import Foundation

/// 受け取り箱。共有シートの部品（ShareExtension）が書き、アプリ（InboxPlugin）が読む。
/// 置き場所は App Group の共有フォルダの inbox/<id>/（item.json と写真）。
/// 共有の部品はネットにもログインにもさわらず、ここに置くだけ。調べものと保存はアプリがする。
enum Inbox {
    static let appGroup = "group.com.waku68.paratrail"

    struct Image: Codable {
        var file: String          // フォルダの中のファイル名（JPEG）
        var width: Int
        var height: Int
        var takenAt: String?      // 撮った日時（写真の EXIF。わかったときだけ。"yyyy:MM:dd HH:mm:ss"）
        var latitude: Double?     // 撮った場所（写真に残っていたときだけ）
        var longitude: Double?
    }

    /// 地図アプリが渡した場所（Apple マップの com.apple.mapkit.map-item を読んだもの）
    struct Place: Codable {
        var name: String?
        var latitude: Double
        var longitude: Double
        var address: String?
        var url: String?          // お店などのホームページ（わかったときだけ）
    }

    struct Item: Codable {
        var id: String
        var createdAt: String     // 受け取った日時（ISO 8601）
        var urls: [String] = []
        var texts: [String] = []
        var vcards: [String] = [] // 地図アプリの場所など（vCard の文字のまま）
        var images: [Image] = []
        var places: [Place]? = nil // 前の版の item.json には無いので、なくても読めるように省略可にしておく
        var types: [String] = []  // 届いた種類（どのアプリが何を渡すか、しらべるため）
    }

    /// 受け取り箱の場所。App Group が使えないとき（署名なしのビルドなど）は一時フォルダ
    static func root() -> URL {
        let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)
            ?? FileManager.default.temporaryDirectory
        return base.appendingPathComponent("inbox", isDirectory: true)
    }

    /// 共有シートの部品が、どこまで進んだかの記録（Phase 0 の確かめ用）。アプリの READ でログに出す。
    /// 部品が途中で落ちても、最後に書いた行でどこまで進んだかがわかる。
    static func traceURL() -> URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)?
            .appendingPathComponent("share-trace.txt")
    }

    static func trace(_ message: String) {
        guard let url = traceURL() else { return }
        let time = ISO8601DateFormatter().string(from: Date())
        var text = (try? String(contentsOf: url, encoding: .utf8)) ?? ""
        text += "\(time) \(message)\n"
        if text.utf8.count > 8000 { text = String(text.suffix(6000)) }
        try? text.write(to: url, atomically: true, encoding: .utf8)
    }

    static func readTrace() -> String {
        guard let url = traceURL() else { return "" }
        return (try? String(contentsOf: url, encoding: .utf8)) ?? ""
    }

    static func folder(_ id: String) -> URL {
        root().appendingPathComponent(id, isDirectory: true)
    }

    /// item.json は写真を書き終えてから最後に書く（アプリが書きかけを読まないように）
    static func save(_ item: Item) throws {
        let dir = folder(item.id)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let data = try JSONEncoder().encode(item)
        try data.write(to: dir.appendingPathComponent("item.json"), options: .atomic)
    }

    static func list() -> [Item] {
        let fm = FileManager.default
        guard let dirs = try? fm.contentsOfDirectory(at: root(), includingPropertiesForKeys: nil) else { return [] }
        let items = dirs.compactMap { dir -> Item? in
            guard let data = try? Data(contentsOf: dir.appendingPathComponent("item.json")) else { return nil }
            return try? JSONDecoder().decode(Item.self, from: data)
        }
        return items.sorted { $0.createdAt > $1.createdAt }
    }

    static func remove(_ id: String) throws {
        let dir = folder(id).standardizedFileURL
        // id に「..」や「/」が入っていて、受け取り箱の外を指していたら消さない
        guard dir.deletingLastPathComponent().path == root().standardizedFileURL.path else { return }
        if FileManager.default.fileExists(atPath: dir.path) {
            try FileManager.default.removeItem(at: dir)
        }
    }
}
