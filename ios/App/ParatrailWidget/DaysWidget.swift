import AppIntents
import SwiftUI
import WidgetKit

/// 写真のどのあたりを見せるか（横長の中サイズでは、たて長の写真の一部しか入らないため）
enum PhotoPart: String, AppEnum {
    case upper, middle, lower
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "widget.part"
    static var caseDisplayRepresentations: [PhotoPart: DisplayRepresentation] = [
        .upper: "widget.part.upper", .middle: "widget.part.middle", .lower: "widget.part.lower",
    ]
    var focus: CGFloat {
        switch self {
        case .upper: return 0.25
        case .middle: return 0.5
        case .lower: return 0.85
        }
    }
}

struct DaysIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "widget.days.name"
    static var description = IntentDescription("widget.days.about")
    @Parameter(title: "widget.part", default: .upper) var part: PhotoPart
}

struct DaysEntry: TimelineEntry {
    let date: Date
    let summary: WidgetStore.Summary?
    let focus: CGFloat
}

struct DaysProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> DaysEntry { DaysEntry(date: Date(), summary: WidgetStore.load(), focus: 0.25) }

    func snapshot(for configuration: DaysIntent, in context: Context) async -> DaysEntry {
        DaysEntry(date: Date(), summary: WidgetStore.load(), focus: configuration.part.focus)
    }

    /// 0 時ごとに区切る。3日ぶん作っておいて、終わったらまた作る
    func timeline(for configuration: DaysIntent, in context: Context) async -> Timeline<DaysEntry> {
        let summary = WidgetStore.load(), now = Date()
        let dates = [now] + Clock.next([0], after: now, count: 3)
        return Timeline(entries: dates.map { DaysEntry(date: $0, summary: summary, focus: configuration.part.focus) }, policy: .atEnd)
    }
}

/// 日数（小・中・ロック画面の丸と横長）。HOME の写真に、数字だけをのせる
struct DaysWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "Days", intent: DaysIntent.self, provider: DaysProvider()) { DaysView(entry: $0) }
            .configurationDisplayName("widget.days.name")
            .description("widget.days.about")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
            .contentMarginsDisabled()
    }
}

struct DaysView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode
    let entry: DaysEntry

    private var day: WidgetStore.Day { entry.summary?.day(entry.date) ?? WidgetStore.Day() }
    private var ground: Color { entry.summary.map { Color(hex: $0.colors.pink) } ?? Base.pink }

    var body: some View {
        content
            .containerBackground(for: .widget) { ground }
    }

    @ViewBuilder private var content: some View {
        switch family {
        case .accessoryCircular: circle
        case .accessoryRectangular: line
        default: home
        }
    }

    // ロック画面：iPhone が1色にする。字だけ
    private var circle: some View {
        ZStack {
            AccessoryWidgetBackground()
            Text(day.n.map { "\($0)" } ?? "–").font(.anton(24)).lineLimit(1).minimumScaleFactor(0.5).padding(.horizontal, 7)
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(day.say ?? "")
    }

    private var line: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let n = day.n {
                Text(String(n)).font(.anton(26)).lineLimit(1).frame(height: 30).accessibilityLabel(day.say ?? String(n))
            }
            if let next = day.next, let left = day.left {
                Text(next).font(.system(size: 13, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8)
                Text(left).font(.system(size: 13, weight: .semibold)).lineLimit(1)
            }
            if entry.summary == nil { Text("widget.empty").font(.system(size: 12)).minimumScaleFactor(0.8) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    @ViewBuilder private var home: some View {
        if let summary = entry.summary {
            let medium = family == .systemMedium
            // 写真があれば白い字、なければテーマの色の地に紺の字
            let ink = summary.back != nil || mode != .fullColor ? Color.white : Color(hex: summary.colors.navy)
            ZStack(alignment: .bottomLeading) {
                if let back = summary.back {
                    CutPhoto(file: back, focus: entry.focus, shade: true, blank: Color(hex: summary.colors.navy))
                }
                HStack(alignment: .lastTextBaseline, spacing: 12) {
                    if let n = day.n {
                        Text(String(n)).font(.anton(medium ? 72 : 58)).lineLimit(1).minimumScaleFactor(0.5)
                            .accessibilityLabel(day.say ?? String(n))
                    }
                    Spacer(minLength: 0)
                    if medium, let next = day.next, let left = day.left {
                        VStack(alignment: .trailing, spacing: 2) { Text(next).lineLimit(2); Text(left).lineLimit(1) }
                            .font(.system(size: 14, weight: .bold)).multilineTextAlignment(.trailing).minimumScaleFactor(0.8)
                    }
                }
                .foregroundStyle(ink)
                .alignmentGuide(.bottom) { $0[.lastTextBaseline] }
                .padding(.horizontal, 16).padding(.bottom, 16)
            }
        } else {
            EmptyNote(text: "widget.empty", color: mode == .fullColor ? Base.navy : .white)
        }
    }
}
