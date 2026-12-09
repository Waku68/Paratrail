import WidgetKit
import SwiftUI

/// ホーム画面のウィジェット（設計書 §7.4）。写真・今日の質問・N年前の今日の3つ。
/// 読むのは App Group の widget/ だけ（アプリが置く。Shared/WidgetShelf.swift）。ネットにもログインにもさわらない。
@main
struct ParatrailWidgets: WidgetBundle {
    var body: some Widget {
        PhotoWidget()
        QuestionWidget()
        OnThisDayWidget()
    }
}

/// どのウィジェットも使うもの
enum Shelf {
    /// その日のキー（"yyyy-MM-dd"、端末の暦）
    static func key(_ date: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
    /// 今と、この先 days 日の日付が変わる時刻（タイムラインの区切り）
    static func moments(_ now: Date, days: Int = 7) -> [Date] {
        var out = [now]
        var d = Calendar.current.startOfDay(for: now)
        for _ in 0..<days {
            guard let next = Calendar.current.date(byAdding: .day, value: 1, to: d) else { break }
            out.append(next)
            d = next
        }
        return out
    }
    /// 日ごとに1つずつ進む番号（ランダムの写真を日ごとに入れかえる）
    static func dayNumber(_ date: Date) -> Int {
        let ref = Calendar.current.date(from: DateComponents(year: 2000, month: 1, day: 1)) ?? Date(timeIntervalSince1970: 0)
        let n = Calendar.current.dateComponents([.day], from: ref, to: Calendar.current.startOfDay(for: date)).day ?? 0
        return max(0, n)
    }
    static func image(_ file: String?) -> UIImage? {
        guard let file, let url = WidgetShelf.photoURL(file) else { return nil }
        return UIImage(contentsOfFile: url.path)
    }
    static func photos(_ s: WidgetShelf.Contents) -> [String: WidgetShelf.Photo] {
        Dictionary((s.photos ?? []).map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
    }
    /// 中身がないとき（アプリをまだ開いていない・ログアウトした）の字。中身があれば、アプリの言語の字
    static func noData(_ s: WidgetShelf.Contents?) -> String {
        if let t = s?.text?["none"], s?.state == "none" { return t }
        return String(localized: "Paratrail を開くと、ここに出ます")
    }
    static func entryURL(_ id: String?) -> URL? {
        guard let id, id.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }) else {
            return URL(string: "paratrail://home")
        }
        return URL(string: "paratrail://entry/\(id)")
    }
}

/// アプリの色のテーマ（設定の色）。data.json に入っていなければ、もとのピンクと紺
struct Palette {
    let pink: Color, paper: Color, navy: Color, accent: Color
    init(_ t: WidgetShelf.Theme?) {
        pink = Color(hex: t?.pink, or: 0xF2C4CE)
        paper = Color(hex: t?.paper, or: 0xFBF1EF)
        navy = Color(hex: t?.navy, or: 0x16204F)
        accent = Color(hex: t?.accent, or: 0xF74D7E)
    }
}

extension Color {
    init(hex: String?, or fallback: UInt32) {
        var v = fallback
        if let hex, hex.count == 7, hex.hasPrefix("#"), let n = UInt32(hex.dropFirst(), radix: 16) { v = n }
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

/// 中身がないときの表示
struct MessageView: View {
    let text: String
    let palette: Palette
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("PARATRAIL")
                .font(.system(size: 13, weight: .black).width(.condensed))
                .tracking(1.5)
            Spacer(minLength: 0)
            Text(text)
                .font(.system(size: 13, weight: .bold))
                .minimumScaleFactor(0.7)
        }
        .foregroundStyle(palette.navy)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(16)
        .containerBackground(for: .widget) { palette.pink }
    }
}
