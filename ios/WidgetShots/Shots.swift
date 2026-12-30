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
        // チューリップの絵を色の地に置いたものと、夕日の下のほうだけを切りとったもの（4コマの見本）
        for (name, ground) in [("tulip-pink", "#CFE0EE"), ("tulip-blue", "#F6DDE2")] {
            guard let url = Bundle.main.url(forResource: name, withExtension: "png"), let tulip = UIImage(contentsOfFile: url.path) else { finish("SHOTS FAILED: no \(name).png", out); return }
            let box = CGSize(width: 600, height: 700)
            draw(box) { UIColor(Color(hex: ground)).setFill(); $0.fill(CGRect(origin: .zero, size: box)); tulip.draw(in: CGRect(x: -60, y: 30, width: 720, height: 720 * tulip.size.height / tulip.size.width)) }
                .write(photos, "\(name).jpg")
        }
        if let sea = UIImage(data: data) { draw(CGSize(width: 600, height: 600)) { _ in sea.draw(in: CGRect(x: -500, y: -480, width: 1800, height: 1200)) }.write(photos, "wide2.jpg") }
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
                let p = DaysEntry(date: now, summary: summary(day, back: nil))
                save("pass-small-\(name)-\(tag)", s, PassFace(entry: p, family: .systemSmall, full: true), out)
                save("pass-medium-\(name)-\(tag)", m, PassFace(entry: p, family: .systemMedium, full: true), out)
                func four(_ files: [String]) -> PhotoEntry { PhotoEntry(date: now, summary: summary(day, back: nil), photos: files.map { .init(file: $0, title: "", date: "2025.05.03") }) }
                let ph = four(["wide.jpg", "tulip-pink.jpg", "tall.jpg", "tulip-blue.jpg"])
                save("four-small-\(name)-\(tag)", s, PhotoFace(entry: ph, family: .systemSmall, full: true), out)
                save("four-medium-\(name)-\(tag)", m, PhotoFace(entry: ph, family: .systemMedium, full: true), out)
                if tag == "ja" {
                    let l = name == "l" ? CGSize(width: 364, height: 382) : CGSize(width: 321, height: 324)
                    let nice = four(["wide.jpg", "tulip-pink.jpg", "tulip-blue.jpg", "wide2.jpg"])
                    save("four-nice-small-\(name)", s, PhotoFace(entry: nice, family: .systemSmall, full: true), out)
                    save("four-nice-medium-\(name)", m, PhotoFace(entry: nice, family: .systemMedium, full: true), out)
                    save("four-nice-large-\(name)", l, PhotoFace(entry: nice, family: .systemLarge, full: true), out)
                    for n in 1...3 {
                        let few = four(["wide.jpg", "tulip-pink.jpg", "tall.jpg"].prefix(n).map { $0 })
                        save("four-only\(n)-small-\(name)", s, PhotoFace(entry: few, family: .systemSmall, full: true), out)
                        save("four-only\(n)-medium-\(name)", m, PhotoFace(entry: few, family: .systemMedium, full: true), out)
                    }
                    save("four-large-\(name)", l, PhotoFace(entry: ph, family: .systemLarge, full: true), out)
                    save("tint-pass-medium-\(name)", m, PassFace(entry: p, family: .systemMedium, full: false), out, ground: .gray)
                }
                save("lock-circle-\(name)-\(tag)", CGSize(width: 72, height: 72), DaysFace(entry: p, family: .accessoryCircular, full: false).foregroundStyle(.white), out, ground: .gray)
                save("lock-line-\(name)-\(tag)", CGSize(width: name == "l" ? 172 : 153, height: name == "l" ? 76 : 68), DaysFace(entry: p, family: .accessoryRectangular, full: false).foregroundStyle(.white), out, ground: .gray)
            }
        }
        save("empty", big, DaysFace(entry: DaysEntry(date: now, summary: nil), family: .systemSmall, full: true), out)
        store(photos, out, now)
        checkTurns()
        finish(missed.isEmpty ? "SHOTS DONE" : "SHOTS FAILED: \(missed.joined(separator: " "))", out)
    }

    /// ストアのスクリーンショット用（scripts/store-shots の 7）。サンプルの写真と、900日め（2026.12.15）の文
    static func store(_ photos: URL, _ out: URL, _ now: Date) {
        let names = ["jellyfish", "strawberries", "cafe", "spotted-jelly", "market"]
        for n in names {
            guard let url = Bundle.main.url(forResource: n, withExtension: "jpg"), let data = try? Data(contentsOf: url) else { missed.append("store-photo-\(n)"); return }
            try? data.write(to: photos.appendingPathComponent("\(n).jpg"))
        }
        func four(_ s: WidgetStore.Summary, _ files: [String]) -> PhotoEntry { PhotoEntry(date: now, summary: s, photos: files.map { .init(file: "\($0).jpg", title: "", date: "") }) }
        for (tag, what, next, left) in [("ja", "2年6ヶ月", "2年6ヶ月まで", "あと13日"), ("en", "2 years 6 months", "2 years 6 months", "in 13 days"), ("ko", "2년 6개월", "2년 6개월까지", "13일 남음")] {
            let day = WidgetStore.Day(n: 900, say: "", next: next, left: left, what: what, on: "2026.12.28")
            let s = WidgetStore.Summary(start: "2024-06-28", days: [Clock.key(now): day], back: "jellyfish.jpg", random: [], pinned: [], colors: .init(pink: "#F2C4CE", navy: "#16204F"))
            let e = DaysEntry(date: now, summary: s), small = CGSize(width: 170, height: 170)
            save("store-\(tag)-days", small, DaysFace(entry: e, family: .systemSmall, full: true), out, scale: 4)
            save("store-\(tag)-four", small, PhotoFace(entry: four(s, ["cafe", "spotted-jelly", "strawberries", "market"]), family: .systemSmall, full: true), out, scale: 4)
            save("store-\(tag)-pass", CGSize(width: 364, height: 170), PassFace(entry: e, family: .systemMedium, full: true), out, scale: 4)
            save("store-\(tag)-large", CGSize(width: 364, height: 382), PhotoFace(entry: four(s, ["strawberries", "jellyfish", "market", "cafe"]), family: .systemLarge, full: true), out, scale: 4)
        }
    }

    /// ランダムの写真の回り方：同じ組が続かない・1つの組に同じ写真が2枚ない・ひと回りで全部出る。区切りは 30 分ごと
    static func checkTurns() {
        for n in [1, 3, 4, 5, 7, 8, 9, 12, 20] {
            var s = WidgetStore.Summary(start: nil, days: [:], back: nil, random: [], pinned: [], colors: .init(pink: "#F2C4CE", navy: "#16204F"))
            s.random = (0..<n).map { .init(file: "p\($0).jpg", title: "", date: "") }
            let now = PhotoTurn.number(Date(), opened: 0)
            let sets = (0..<200).map { s.randomPhotos(now + $0, count: 4, except: []).map(\.file) }
            if sets.contains(where: { $0.count != min(4, n) || Set($0).count != $0.count }) { missed.append("turn-count-\(n)") }
            let same = zip(sets, sets.dropFirst()).filter { Set($0) == Set($1) }.count
            if n > 4 && same > 0 { missed.append("turn-same-\(n)x\(same)") }
            if Set(sets.prefix(40).joined()).count != n { missed.append("turn-all-\(n)") }
            if s.randomPhotos(now, count: 3, except: ["p0.jpg"]).contains(where: { $0.file == "p0.jpg" }) { missed.append("turn-except-\(n)") }
        }
        let now = Date(), dates = PhotoTurn.dates(after: now, count: 12)
        if dates.count < 13 || dates[0] != now || zip(dates, dates.dropFirst()).contains(where: { $1 <= $0 || $1.timeIntervalSince($0) > PhotoTurn.every }) { missed.append("turn-dates") }
    }

    static var missed: [String] = []
    static func finish(_ text: String, _ out: URL) { try? text.write(to: out.appendingPathComponent("result.txt"), atomically: true, encoding: .utf8) }

    /// 地（ground）に見なれない緑を敷く：写真や紙が枠いっぱいに届いていなければ、緑が見える
    static func save<V: View>(_ name: String, _ size: CGSize, _ view: V, _ out: URL, ground: Color = .green, scale: CGFloat = 2) {
        let r = ImageRenderer(content: view.frame(width: size.width, height: size.height).background(ground).clipped())
        r.scale = scale
        r.proposedSize = ProposedViewSize(size)
        guard let data = r.uiImage?.jpegData(compressionQuality: 0.85) else { missed.append(name); return }
        try? data.write(to: out.appendingPathComponent("\(name).jpg"))
    }

    static func draw(_ size: CGSize, _ body: (UIGraphicsImageRendererContext) -> Void) -> UIImage {
        let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = true
        return UIGraphicsImageRenderer(size: size, format: f).image(actions: body)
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

private extension UIImage {
    func write(_ folder: URL, _ name: String) { try? jpegData(compressionQuality: 0.9)?.write(to: folder.appendingPathComponent(name)) }
}
