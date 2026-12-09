import WidgetKit
import SwiftUI

/// N年前の今日のウィジェット：前の年の同じ月日の思い出（写真のある場所・贈りもの）を、えらんだ見た目で。
/// その日にいくつかあれば、新しい年のものから。なければ「まだありません」。タップでその記録を開く。
struct OnThisDayEntry: TimelineEntry {
    let date: Date
    let look: PhotoLook
    let palette: Palette
    let image: UIImage?
    let caption: String
    let sub: String
    let header: String
    let message: String?
    let link: URL?
}

struct OnThisDayProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> OnThisDayEntry { sample(.polaroid) }

    func snapshot(for configuration: OnThisDayConfig, in context: Context) async -> OnThisDayEntry {
        let e = entry(configuration, Date())
        if context.isPreview && e.image == nil { return sample(configuration.look) }
        return e
    }

    func timeline(for configuration: OnThisDayConfig, in context: Context) async -> Timeline<OnThisDayEntry> {
        Timeline(entries: Shelf.moments(Date()).map { entry(configuration, $0) }, policy: .atEnd)
    }

    private func sample(_ look: PhotoLook) -> OnThisDayEntry {
        OnThisDayEntry(date: Date(), look: look, palette: Palette(nil), image: nil, caption: String(localized: "N年前の今日"), sub: "",
                       header: "", message: nil, link: nil)
    }

    private func entry(_ c: OnThisDayConfig, _ date: Date) -> OnThisDayEntry {
        let s = WidgetShelf.load()
        let palette = Palette(s?.theme)
        guard let s, s.state == "ok" else {
            return OnThisDayEntry(date: date, look: c.look, palette: palette, image: nil, caption: "", sub: "", header: "",
                                  message: Shelf.noData(s), link: nil)
        }
        let photos = Shelf.photos(s)
        let items = s.onThisDay?.first(where: { $0.d == Shelf.key(date) })?.items ?? []
        guard let item = items.first(where: { photos[$0.id] != nil }), let photo = photos[item.id] else {
            return OnThisDayEntry(date: date, look: c.look, palette: palette, image: nil, caption: "", sub: "",
                                  header: s.text?["onThisDay"] ?? "", message: s.text?["noMemory"] ?? "", link: URL(string: "paratrail://home"))
        }
        return OnThisDayEntry(date: date, look: c.look, palette: palette, image: Shelf.image(photo.file),
                              caption: item.label, sub: photo.title ?? "", header: "", message: nil, link: Shelf.entryURL(photo.id))
    }
}

struct OnThisDayWidgetView: View {
    let entry: OnThisDayEntry
    var body: some View {
        Group {
            if let message = entry.message {
                if entry.header.isEmpty {
                    MessageView(text: message, palette: entry.palette)
                } else {
                    // その日の思い出がない：見出しと、まだないことを
                    VStack(alignment: .leading, spacing: 6) {
                        Image(systemName: "calendar").font(.system(size: 18, weight: .bold))
                        Text(entry.header).font(.system(size: 15, weight: .heavy))
                        Spacer(minLength: 0)
                        Text(message).font(.system(size: 12, weight: .semibold)).opacity(0.75).minimumScaleFactor(0.7)
                    }
                    .foregroundStyle(entry.palette.navy)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .padding(14)
                    .containerBackground(for: .widget) { entry.palette.paper }
                }
            } else {
                LookView(look: entry.look, image: entry.image, caption: entry.caption, sub: entry.sub, palette: entry.palette)
            }
        }
        .widgetURL(entry.link)
    }
}

struct OnThisDayWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "paratrail.onthisday", intent: OnThisDayConfig.self, provider: OnThisDayProvider()) { entry in
            OnThisDayWidgetView(entry: entry)
        }
        .configurationDisplayName("N年前の今日")
        .description("前の年の同じ日の思い出を出します。")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
        .contentMarginsDisabled()
    }
}
