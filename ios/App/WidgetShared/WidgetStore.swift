import Foundation

/// ウィジェットの置き場。アプリ（WidgetsPlugin）が書き、ウィジェット（ParatrailWidget）が読む。
/// 置き場所は App Group の widget/（summary.json と photos/）。中身は www/js/widget.js が作る。
/// 数え方と文はアプリの側だけにあり、ウィジェットは「今日の分」を出すだけ。
enum WidgetStore {
    static let appGroup = "group.com.waku68.paratrail"

    /// 1日ぶん。n：ふたりの日数、say：読み上げの文、next・left：つぎの記念日（「◯◯まで」）と、あと何日か、
    /// what・on：つぎの記念日の名前だけと、その日（"2027.01.01"。搭乗券で使う）
    struct Day: Codable {
        var n: Int?
        var say: String?
        var next: String?
        var left: String?
        var what: String?
        var on: String?
    }

    struct Photo: Codable {
        var file: String
        var title: String
        var date: String
    }

    struct Colors: Codable {
        var pink: String
        var navy: String
    }

    struct Summary: Codable {
        var start: String?          // 付き合った日（"yyyy-MM-dd"）
        var fromOne: Bool?         // 付き合った日を 1 日めと数えるか（ふたりの設定。前の版が置いたものにはない）
        var days: [String: Day]     // "yyyy-MM-dd" → その日の分（アプリを開いた日から 400 日）
        var back: String?           // 日数のうしろに敷く写真
        var random: [Photo]
        var pinned: [Photo]
        var colors: Colors
    }

    /// App Group が使えないとき（署名なしのビルドなど）は nil
    static func root() -> URL? {
        #if WIDGET_SHOTS
        return FileManager.default.temporaryDirectory.appendingPathComponent("widget", isDirectory: true)   // 画像にして見るとき（ios/WidgetShots/）
        #else
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)?
            .appendingPathComponent("widget", isDirectory: true)
        #endif
    }

    static func summaryURL() -> URL? { root()?.appendingPathComponent("summary.json") }
    static func photos() -> URL? { root()?.appendingPathComponent("photos", isDirectory: true) }

    /// 写真の場所。名前はアプリが作った形（英数字とハイフンと .jpg）だけ。フォルダの外を指すものは受けつけない
    static func photo(_ file: String) -> URL? {
        guard file.range(of: "^[a-z0-9-]+\\.jpg$", options: .regularExpression) != nil else { return nil }
        return photos()?.appendingPathComponent(file)
    }

    /// アプリを開いた回数。ランダムの写真を、開くたびに次の組にするため
    private static func openedURL() -> URL? { root()?.appendingPathComponent("opened.txt") }
    static func opened() -> Int { openedURL().flatMap { try? String(contentsOf: $0, encoding: .utf8) }.flatMap { Int($0) } ?? 0 }
    static func countOpened() throws {
        guard let url = openedURL() else { return }
        try String((opened() + 1) % 1_000_000).write(to: url, atomically: true, encoding: .utf8)
    }

    static func load() -> Summary? {
        guard let url = summaryURL(), let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Summary.self, from: data)
    }
}
