import Foundation

/// ホーム画面のウィジェットの棚（設計書 §7.4）。アプリ（WidgetPlugin）が書き、ウィジェット（Widgets）が読む。
/// 置き場所は App Group の共有フォルダの widget/：まとめの data.json と、縮めた写真の p/<名前>.jpg。
/// 中身は画面の側（www/js/widget.js）が作る。字はアプリでえらんでいる言語で入っている。
/// ウィジェットはネットにもログインにもさわらず、ここだけを読む。
enum WidgetShelf {
    static func root() -> URL {
        let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Inbox.appGroup)
            ?? FileManager.default.temporaryDirectory
        return base.appendingPathComponent("widget", isDirectory: true)
    }
    static func dataURL() -> URL { root().appendingPathComponent("data.json") }
    static func photosDir() -> URL { root().appendingPathComponent("p", isDirectory: true) }

    /// 写真のファイル名として受けつける形（フォルダの外を指さないように）
    static func validName(_ name: String) -> Bool {
        !name.isEmpty && name.count <= 80 && !name.hasPrefix(".")
            && name.unicodeScalars.allSatisfy { ($0.isASCII && CharacterSet.alphanumerics.contains($0)) || "._-".unicodeScalars.contains($0) }
    }
    static func photoURL(_ name: String) -> URL? {
        validName(name) ? photosDir().appendingPathComponent(name) : nil
    }

    // ---------- まとめ（data.json）の形。版 v: 1。足すときは省略可にして、前の版も読めるように ----------
    struct Theme: Codable { var pink: String?; var paper: String?; var navy: String?; var accent: String? }
    /// その日の日数（d：その日 "yyyy-MM-dd"）。next：次の記念日まで（なければ空）
    struct Day: Codable { var d: String; var count: String; var unit: String; var since: String; var next: String? }
    struct Photo: Codable { var id: String; var file: String; var title: String?; var date: String? }
    struct Question: Codable { var d: String; var text: String; var me: Bool?; var partner: Bool? }
    struct Memory: Codable { var id: String; var label: String }
    struct OnDay: Codable { var d: String; var items: [Memory] }
    struct Contents: Codable {
        var v: Int
        var state: String          // "ok"：ふたりがいる。"none"：どのふたりにもいない
        var lang: String?
        var theme: Theme?
        var text: [String: String]?
        var days: [Day]?
        var photos: [Photo]?
        var random: [String]?
        var picks: [String]?
        var questions: [Question]?
        var onThisDay: [OnDay]?
    }

    /// 読めなければ nil（まだアプリを開いていない・ログアウトした）
    static func load() -> Contents? {
        guard let raw = try? Data(contentsOf: dataURL()) else { return nil }
        return try? JSONDecoder().decode(Contents.self, from: raw)
    }
}
