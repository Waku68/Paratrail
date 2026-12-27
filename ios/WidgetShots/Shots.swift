import CoreText
import SwiftUI
import WidgetKit

/// 見本の中身で、ウィジェットを1つずつ画像にして Documents に置く。終わったら result.txt を書く。
/// 数字と日付は見本（本物の値は使わない）。写真は、画面の絵（wide.jpg）と、ここで描くたて長の目盛り（tall.jpg）
@main
struct ShotsApp: App {
    // 画面が立ち上がってから描く（起動の途中で描くと、止まったままになることがある）
    var body: some Scene { WindowGroup { Color.white.task { Shots.run() } } }
}

@MainActor enum Shots {
    static func run() {
        if let font = Bundle.main.url(forResource: "Anton-Regular", withExtension: "ttf") { CTFontManagerRegisterFontsForURL(font as CFURL, .process, nil) }
        let files = FileManager.default, out = files.urls(for: .documentDirectory, in: .userDomainMask)[0]
        guard let photos = WidgetStore.photos() else { finish("SHOTS FAILED: no folder", out); return }
        try? files.createDirectory(at: photos, withIntermediateDirectories: true)
        try? files.createDirectory(at: out, withIntermediateDirectories: true)
        // wide.jpg は、流す前に CI が www/assets の絵から作って入れる
        guard let wide = Bundle.main.url(forResource: "wide", withExtension: "jpg"), let data = try? Data(contentsOf: wide) else { finish("SHOTS FAILED: no wide.jpg", out); return }
        try? data.write(to: photos.appendingPathComponent("wide.jpg"))
        try? tall().jpegData(compressionQuality: 0.9)?.write(to: photos.appendingPathComponent("tall.jpg"))

        let now = Date(), key = Clock.key(now)
        func summary(_ day: WidgetStore.Day, back: String?) -> WidgetStore.Summary {
            WidgetStore.Summary(start: "2024-04-01", days: [key: day], back: back, random: [], pinned: [], colors: .init(pink: "#F2C4CE", navy: "#16204F"))
        }
        let ja = WidgetStore.Day(n: 1000, say: "", next: "2年9ヶ月まで", left: "あと12日", what: "2年9ヶ月", on: "2027.01.01")
        let en = WidgetStore.Day(n: 12345, say: "", next: "The day we first met at the station", left: "in 128 days", what: "The day we first met at the station", on: "2027.05.03")
        let big = CGSize(width: 170, height: 170), small = CGSize(width: 148, height: 148)
        let bigM = CGSize(width: 364, height: 170), smallM = CGSize(width: 321, height: 148)

        for (name, s, m) in [("l", big, bigM), ("s", small, smallM)] {
            for (tag, day) in [("ja", ja), ("en", en)] {
                for back in ["wide.jpg", "tall.jpg"] {
                    let e = DaysEntry(date: now, summary: summary(day, back: back))
                    save("photo-small-\(name)-\(tag)-\(back.prefix(4))", s, DaysFace(entry: e, family: .systemSmall, full: true), out)
                    save("photo-medium-\(name)-\(tag)-\(back.prefix(4))", m, DaysFace(entry: e, family: .systemMedium, full: true), out)
                }
                let p = DaysEntry(date: now, summary: summary(day, back: nil), look: .pass)
                save("pass-small-\(name)-\(tag)", s, DaysFace(entry: p, family: .systemSmall, full: true), out)
                save("pass-medium-\(name)-\(tag)", m, DaysFace(entry: p, family: .systemMedium, full: true), out)
                let ph = PhotoEntry(date: now, summary: summary(day, back: nil), photo: .init(file: "wide.jpg", title: tag == "ja" ? "海の見えるカフェ" : "The café by the sea with the blue door", date: "2025.05.03"))
                save("pola-small-\(name)-\(tag)", s, PhotoFace(entry: ph, family: .systemSmall, full: true), out)
                save("pola-medium-\(name)-\(tag)", m, PhotoFace(entry: ph, family: .systemMedium, full: true), out)
                if tag == "ja" {
                    save("pola-large-\(name)", name == "l" ? CGSize(width: 364, height: 382) : CGSize(width: 321, height: 324), PhotoFace(entry: ph, family: .systemLarge, full: true), out)
                    save("tint-pass-medium-\(name)", m, DaysFace(entry: p, family: .systemMedium, full: false), out, ground: .gray)
                }
                save("lock-circle-\(name)-\(tag)", CGSize(width: 72, height: 72), DaysFace(entry: p, family: .accessoryCircular, full: false).foregroundStyle(.white), out, ground: .gray)
                save("lock-line-\(name)-\(tag)", CGSize(width: name == "l" ? 172 : 153, height: name == "l" ? 76 : 68), DaysFace(entry: p, family: .accessoryRectangular, full: false).foregroundStyle(.white), out, ground: .gray)
            }
        }
        save("empty", big, DaysFace(entry: DaysEntry(date: now, summary: nil), family: .systemSmall, full: true), out)
        finish(missed.isEmpty ? "SHOTS DONE" : "SHOTS FAILED: \(missed.joined(separator: " "))", out)
    }

    static var missed: [String] = []
    static func finish(_ text: String, _ out: URL) { try? text.write(to: out.appendingPathComponent("result.txt"), atomically: true, encoding: .utf8) }

    /// 地（ground）に見なれない緑を敷く：写真や紙が枠いっぱいに届いていなければ、緑が見える
    static func save<V: View>(_ name: String, _ size: CGSize, _ view: V, _ out: URL, ground: Color = .green) {
        let r = ImageRenderer(content: view.frame(width: size.width, height: size.height).background(ground).clipped())
        r.scale = 2
        r.proposedSize = ProposedViewSize(size)
        guard let data = r.uiImage?.jpegData(compressionQuality: 0.85) else { missed.append(name); return }
        try? data.write(to: out.appendingPathComponent("\(name).jpg"))
    }

    /// たて長の見本：上から 0〜9 の目盛りと、上から3割のところに丸（顔のつもり）
    static func tall() -> UIImage {
        let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = true
        return UIGraphicsImageRenderer(size: CGSize(width: 1050, height: 1400), format: f).image { c in
            for i in 0..<10 {
                UIColor(hue: 0.55, saturation: 0.15 + 0.05 * CGFloat(i), brightness: 0.95 - 0.04 * CGFloat(i), alpha: 1).setFill()
                c.fill(CGRect(x: 0, y: i * 140, width: 1050, height: 140))
                ("\(i)" as NSString).draw(at: CGPoint(x: 30, y: i * 140 + 20), withAttributes: [.font: UIFont.boldSystemFont(ofSize: 80), .foregroundColor: UIColor.darkGray])
            }
            UIColor(red: 1, green: 0.85, blue: 0.7, alpha: 1).setFill()
            c.cgContext.fillEllipse(in: CGRect(x: 375, y: 270, width: 300, height: 300))
        }
    }
}
