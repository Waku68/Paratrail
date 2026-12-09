import WidgetKit
import SwiftUI

/// 写真のウィジェット：ふたりの思い出（場所・贈りもの）の写真を、えらんだ見た目で。
/// ランダムは日ごとに入れかわる（アプリが入れた候補を、日の番号で回す）。固定は、編集の画面でえらんだ1枚。
/// 「日数も出す」にすると、題のかわりに付き合って何日目かと次の記念日を出す。タップでその記録を開く。
struct PhotoEntry: TimelineEntry {
    let date: Date
    let look: PhotoLook
    let palette: Palette
    let image: UIImage?
    let caption: String
    let sub: String
    let message: String?   // 出せる写真がないときの字
    let link: URL?
}

struct PhotoProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> PhotoEntry { sample(.polaroid) }

    func snapshot(for configuration: PhotoConfig, in context: Context) async -> PhotoEntry {
        let e = entry(configuration, Date())
        // ウィジェットの一覧では、写真がなくても見た目がわかるように見本を出す
        if context.isPreview && e.image == nil { return sample(configuration.look) }
        return e
    }

    func timeline(for configuration: PhotoConfig, in context: Context) async -> Timeline<PhotoEntry> {
        Timeline(entries: Shelf.moments(Date()).map { entry(configuration, $0) }, policy: .atEnd)
    }

    private func sample(_ look: PhotoLook) -> PhotoEntry {
        PhotoEntry(date: Date(), look: look, palette: Palette(nil), image: nil, caption: "PARATRAIL", sub: "", message: nil, link: nil)
    }

    private func entry(_ c: PhotoConfig, _ date: Date) -> PhotoEntry {
        let s = WidgetShelf.load()
        let palette = Palette(s?.theme)
        guard let s, s.state == "ok" else {
            return PhotoEntry(date: date, look: c.look, palette: palette, image: nil, caption: "", sub: "", message: Shelf.noData(s), link: nil)
        }
        let photos = Shelf.photos(s)
        var chosen: WidgetShelf.Photo? = nil
        if c.pick == .fixed, let id = c.photo?.id { chosen = photos[id] }
        if chosen == nil {
            // 固定の写真が消えていたときも、ランダムにする
            let pool = (s.random ?? []).compactMap { photos[$0] }
            if !pool.isEmpty { chosen = pool[Shelf.dayNumber(date) % pool.count] }
        }
        guard let photo = chosen else {
            return PhotoEntry(date: date, look: c.look, palette: palette, image: nil, caption: "", sub: "",
                              message: s.text?["noPhotos"] ?? "", link: URL(string: "paratrail://home"))
        }
        var caption = photo.title ?? "", sub = photo.date ?? ""
        if caption.isEmpty { caption = sub; sub = "" }
        if c.showDays, let day = s.days?.first(where: { $0.d == Shelf.key(date) }) {
            caption = "\(day.count) \(day.unit)"
            sub = (day.next ?? "").isEmpty ? day.since : (day.next ?? "")
        }
        return PhotoEntry(date: date, look: c.look, palette: palette, image: Shelf.image(photo.file),
                          caption: caption, sub: sub, message: nil, link: Shelf.entryURL(photo.id))
    }
}

struct PhotoWidgetView: View {
    let entry: PhotoEntry
    var body: some View {
        Group {
            if let message = entry.message {
                MessageView(text: message, palette: entry.palette)
            } else {
                LookView(look: entry.look, image: entry.image, caption: entry.caption, sub: entry.sub, palette: entry.palette)
            }
        }
        .widgetURL(entry.link)
    }
}

struct PhotoWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "paratrail.photo", intent: PhotoConfig.self, provider: PhotoProvider()) { entry in
            PhotoWidgetView(entry: entry)
        }
        .configurationDisplayName("写真")
        .description("ふたりの思い出の写真を、えらんだ見た目で出します。")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
        .contentMarginsDisabled()
    }
}
