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
    /// 4枚のそれぞれに、ランダムか、固定用の写真をえらぶ（はじめは全部ランダム）
    @Parameter(title: "widget.photo.first") var photo: PhotoChoice?
    @Parameter(title: "widget.photo.second") var second: PhotoChoice?
    @Parameter(title: "widget.photo.third") var third: PhotoChoice?
    @Parameter(title: "widget.photo.fourth") var fourth: PhotoChoice?

    var choices: [PhotoChoice?] { [photo, second, third, fourth] }
}

struct PhotoEntry: TimelineEntry {
    let date: Date
    let summary: WidgetStore.Summary?
    let photos: [WidgetStore.Photo]   // 4枚まで（出せる写真が少なければ、あるだけ）
}

struct PhotoProvider: AppIntentTimelineProvider {
    private func entry(_ date: Date, _ summary: WidgetStore.Summary?, _ choices: [PhotoChoice?]) -> PhotoEntry {
        let fixed = choices.map { c in c.flatMap { c in summary?.pinned.first { $0.file == c.id } } }
        var rest = summary?.randomPhotos(PhotoTurn.number(date, opened: WidgetStore.opened()), count: fixed.filter { $0 == nil }.count, except: Set(fixed.compactMap { $0?.file })) ?? []
        let photos = fixed.compactMap { $0 ?? (rest.isEmpty ? nil : rest.removeFirst()) }
        return PhotoEntry(date: date, summary: summary, photos: photos)
    }

    private static let random: [PhotoChoice?] = [nil, nil, nil, nil]

    func placeholder(in context: Context) -> PhotoEntry { entry(Date(), WidgetStore.load(), Self.random) }

    func snapshot(for configuration: PhotoIntent, in context: Context) async -> PhotoEntry {
        entry(Date(), WidgetStore.load(), configuration.choices)
    }

    /// 30 分ごとに区切る。先に作っておく数は、大で3時間・ほかは6時間ぶん（使えるメモリが 30MB しかないので、大きい写真ほど少なく）
    func timeline(for configuration: PhotoIntent, in context: Context) async -> Timeline<PhotoEntry> {
        let summary = WidgetStore.load()
        let dates = PhotoTurn.dates(after: Date(), count: context.family == .systemLarge ? 6 : 12)
        return Timeline(entries: dates.map { entry($0, summary, configuration.choices) }, policy: .atEnd)
    }
}

/// 思い出の写真（小・中・大）。黒い台紙に、4コマの写真と日数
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
            .containerBackground(for: .widget) { PhotoFace.board }
    }
}

/// 中身（DaysFace と同じく、大きさと色の出し方を外から渡す）
struct PhotoFace: View {
    let entry: PhotoEntry
    let family: WidgetFamily
    let full: Bool

    static let board = Color(hex: "#1B1B1D")   // 台紙。色のテーマでは変えない（写真の色を見せるため）

    private var day: WidgetStore.Day { entry.summary?.day(entry.date) ?? WidgetStore.Day() }

    var body: some View {
        if entry.photos.isEmpty {
            EmptyNote(text: entry.summary == nil ? "widget.empty" : "widget.noPhotos", color: .white).background(full ? Self.board : .clear)
        } else {
            GeometryReader { geo in
                // 字と余白は、ウィジェットの高さ（機種で変わる）に合わせる
                let k = geo.size.height / (family == .systemLarge ? 382 : 170)
                VStack(spacing: 0) {
                    frames(gap: (family == .systemLarge ? 8 : 6) * k)
                    caption(k)
                }
                .padding(.horizontal, (family == .systemLarge ? 20 : 15) * k)
                .padding(.top, (family == .systemLarge ? 20 : 15) * k)
            }
            .background(full ? Self.board : .clear)   // 色つき・クリアのときは、iPhone が用意する地のまま
        }
    }

    /// 中は横に1列、小と大は2段。写真が4枚なければ、あるだけで枠を埋める
    private var rows: [[WidgetStore.Photo]] {
        let p = entry.photos
        if family == .systemMedium || p.count < 2 { return [p] }
        let top = p.count / 2
        return [Array(p[..<top]), Array(p[top...])]
    }

    private func frames(gap: CGFloat) -> some View {
        VStack(spacing: gap) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                HStack(spacing: gap) {
                    ForEach(Array(row.enumerated()), id: \.offset) { _, photo in
                        CutPhoto(file: photo.file, blank: Color.gray.opacity(0.3))
                            .accessibilityElement(children: .ignore)
                            .accessibilityLabel(photo.title.isEmpty ? photo.date : photo.title)
                    }
                }
            }
        }
    }

    /// 写真の下の白い字：日数。中と大は、つぎの記念日も
    private func caption(_ k: CGFloat) -> some View {
        let small = family == .systemSmall, large = family == .systemLarge
        return HStack(spacing: 12 * k) {
            if let n = day.n {
                Digits(text: String(n), size: (small ? 20 : large ? 44 : 26) * k).layoutPriority(1).accessibilityLabel(day.say ?? String(n))
            }
            if !small, let next = day.next, let left = day.left {
                Spacer(minLength: 0)
                Text(verbatim: "\(next) \(left)").font(.system(size: (large ? 17 : 13) * k, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
            }
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity)
        .frame(height: (small ? 37 : large ? 76 : 47) * k)
    }
}
