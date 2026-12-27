import AppIntents
import SwiftUI
import WidgetKit

/// ウィジェットの編集でえらぶ写真：「ランダム」か、アプリの写真の画面で「固定用」にしたもの
struct PhotoChoice: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "widget.photo"
    static var defaultQuery = PhotoQuery()
    static let randomId = "random"

    let id: String
    var title = ""
    var date = ""

    var displayRepresentation: DisplayRepresentation {
        if id == Self.randomId { return DisplayRepresentation(title: "widget.random", subtitle: "widget.random.about") }
        // 題のない写真（HOME の写真など）は日付、それもなければ「写真」
        if title.isEmpty && date.isEmpty { return DisplayRepresentation(title: "widget.photo") }
        return title.isEmpty ? DisplayRepresentation(title: "\(date)") : DisplayRepresentation(title: "\(title)", subtitle: "\(date)")
    }
}

struct PhotoQuery: EntityQuery {
    private func all() -> [PhotoChoice] {
        let pinned = WidgetStore.load()?.pinned ?? []
        return [PhotoChoice(id: PhotoChoice.randomId)] + pinned.map { PhotoChoice(id: $0.file, title: $0.title, date: $0.date) }
    }

    /// 固定用から外した・消えた写真は、ここで見つからなくなり、ランダムに戻る
    func entities(for identifiers: [String]) async throws -> [PhotoChoice] { all().filter { identifiers.contains($0.id) } }
    func suggestedEntities() async throws -> [PhotoChoice] { all() }
    func defaultResult() async -> PhotoChoice? { PhotoChoice(id: PhotoChoice.randomId) }
}

struct PhotoIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "widget.photo.name"
    static var description = IntentDescription("widget.photo.about")
    @Parameter(title: "widget.photo") var photo: PhotoChoice?
}

struct PhotoEntry: TimelineEntry {
    let date: Date
    let summary: WidgetStore.Summary?
    let photo: WidgetStore.Photo?
}

struct PhotoProvider: AppIntentTimelineProvider {
    private func entry(_ date: Date, _ summary: WidgetStore.Summary?, _ choice: PhotoChoice?) -> PhotoEntry {
        let fixed = choice.flatMap { c in summary?.pinned.first { $0.file == c.id } }
        return PhotoEntry(date: date, summary: summary, photo: fixed ?? summary?.randomPhoto(date))
    }

    func placeholder(in context: Context) -> PhotoEntry { entry(Date(), WidgetStore.load(), nil) }

    func snapshot(for configuration: PhotoIntent, in context: Context) async -> PhotoEntry {
        entry(Date(), WidgetStore.load(), configuration.photo)
    }

    /// 0 時（日数）と 5 時（ランダムの写真）で区切る
    func timeline(for configuration: PhotoIntent, in context: Context) async -> Timeline<PhotoEntry> {
        let summary = WidgetStore.load(), now = Date()
        let dates = [now] + Clock.next([0, WidgetStore.Summary.changeHour], after: now, count: 3)
        return Timeline(entries: dates.map { entry($0, summary, configuration.photo) }, policy: .atEnd)
    }
}

/// 思い出の写真（小・中・大）。コルクボードに、ポラロイドを画鋲でとめる
struct PhotoWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "Photo", intent: PhotoIntent.self, provider: PhotoProvider()) { PhotoView(entry: $0) }
            .configurationDisplayName("widget.photo.name")
            .description("widget.photo.about")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
            .contentMarginsDisabled()
    }
}

struct PhotoView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode
    let entry: PhotoEntry
    var body: some View {
        PhotoFace(entry: entry, family: family, full: mode == .fullColor)
            .containerBackground(for: .widget) { Color(hex: "#C69468") }
    }
}

/// 中身（DaysFace と同じく、大きさと色の出し方を外から渡す）
struct PhotoFace: View {
    let entry: PhotoEntry
    let family: WidgetFamily
    let full: Bool

    private var ink: Color { full ? Color(hex: entry.summary?.colors.navy ?? "#16204F") : .white }

    var body: some View {
        GeometryReader { geo in
            ZStack {
                // ホーム画面が色つき・クリアのときは、コルクを出さない（iPhone が用意する地のまま）
                if full { Image("cork").resizable().scaledToFill().frame(width: geo.size.width, height: geo.size.height).clipped() }
                board(geo.size)
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
    }

    @ViewBuilder private func board(_ size: CGSize) -> some View {
        if let photo = entry.photo {
            switch family {
            case .systemLarge:
                polaroid(photo, width: size.width * 0.78, tilt: -2.5)
            case .systemMedium:
                HStack(spacing: size.width * 0.06) {
                    polaroid(photo, width: size.height * 0.7, tilt: -4)
                    if day.n != nil || day.next != nil { note(size) }
                }
            default:
                polaroid(photo, width: size.height * 0.7, tilt: -4)
            }
        } else {
            EmptyNote(text: entry.summary == nil ? "widget.empty" : "widget.noPhotos", color: ink)
                .background(paper(Base.paper)).padding(14)
        }
    }

    private var day: WidgetStore.Day { entry.summary?.day(entry.date) ?? WidgetStore.Day() }

    /// 紙。色つき・クリアのときは字と同じ色になって読めなくなるので、うすくする
    private func paper(_ color: Color) -> some View {
        Rectangle().fill(full ? color : Color.white.opacity(0.18)).shadow(color: .black.opacity(full ? 0.35 : 0), radius: 4, y: 3)
    }

    private func pin(_ width: CGFloat) -> some View {
        Image("pin").photoColors().aspectRatio(86.0 / 102.0, contentMode: .fit).frame(width: width).accessibilityHidden(true)
    }

    private func polaroid(_ photo: WidgetStore.Photo, width: CGFloat, tilt: Double) -> some View {
        let edge = width * 0.055, side = width - edge * 2, big = width > 200
        return VStack(spacing: 0) {
            CutPhoto(file: photo.file, blank: Color.gray.opacity(0.3)).frame(width: side, height: side)
            VStack(spacing: 0) {
                if !photo.title.isEmpty { Text(photo.title).font(.system(size: big ? 17 : 10.5, weight: .bold)) }
                if !photo.date.isEmpty { Text(photo.date).font(.anton(big ? 13 : 8.5)).opacity(0.6) }
            }
            .foregroundStyle(full ? Color(white: 0.13) : .white).lineLimit(1).minimumScaleFactor(0.7)
            .frame(width: side, height: width * (big ? 0.17 : 0.24))
        }
        .padding(.top, edge).padding(.horizontal, edge)
        .background(paper(.white))
        .rotationEffect(.degrees(tilt))
        .overlay(alignment: .top) { pin(big ? 34 : 24).offset(y: big ? -14 : -11) }
        .offset(y: big ? 4 : 3)
        .accessibilityElement(children: .combine)
    }

    /// 中サイズの右：日数と、つぎの記念日を書いた紙
    private func note(_ size: CGSize) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if let n = day.n {
                Digits(text: String(n), size: 44).padding(.top, 6).padding(.bottom, 8).accessibilityLabel(day.say ?? String(n))
            }
            if let next = day.next, let left = day.left {
                Text(next).font(.system(size: 12, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                Text(left).font(.system(size: 12, weight: .bold)).lineLimit(1)
            }
        }
        .foregroundStyle(ink)
        .padding(.horizontal, 14).padding(.vertical, 10)
        .frame(width: size.width * 0.42, alignment: .leading)
        .background(paper(Base.paper))
        .rotationEffect(.degrees(2))
        .overlay(alignment: .top) { pin(24).offset(y: -11) }
    }
}
