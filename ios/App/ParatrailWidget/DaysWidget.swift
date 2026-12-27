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

/// ホーム画面での見た目：HOME の写真か、搭乗券か
enum DaysLook: String, AppEnum {
    case photo, pass
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "widget.look"
    static var caseDisplayRepresentations: [DaysLook: DisplayRepresentation] = [.photo: "widget.look.photo", .pass: "widget.look.pass"]
}

struct DaysIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "widget.days.name"
    static var description = IntentDescription("widget.days.about")
    @Parameter(title: "widget.look", default: .photo) var look: DaysLook
    @Parameter(title: "widget.part", default: .upper) var part: PhotoPart

    /// 搭乗券には写真がないので、「写真の見せるところ」を出さない
    static var parameterSummary: some ParameterSummary {
        When(\.$look, .equalTo, .photo) {
            Summary { \.$look; \.$part }
        } otherwise: {
            Summary { \.$look }
        }
    }
}

struct DaysEntry: TimelineEntry {
    let date: Date
    let summary: WidgetStore.Summary?
    var look: DaysLook = .photo
    var focus: CGFloat = 0.25
}

struct DaysProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> DaysEntry { DaysEntry(date: Date(), summary: WidgetStore.load()) }

    func snapshot(for configuration: DaysIntent, in context: Context) async -> DaysEntry {
        DaysEntry(date: Date(), summary: WidgetStore.load(), look: configuration.look, focus: configuration.part.focus)
    }

    /// 0 時ごとに区切る。3日ぶん作っておいて、終わったらまた作る
    func timeline(for configuration: DaysIntent, in context: Context) async -> Timeline<DaysEntry> {
        let summary = WidgetStore.load(), now = Date()
        let dates = [now] + Clock.next([0], after: now, count: 3)
        return Timeline(entries: dates.map { DaysEntry(date: $0, summary: summary, look: configuration.look, focus: configuration.part.focus) }, policy: .atEnd)
    }
}

/// 日数（小・中・ロック画面の丸と横長）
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

    var body: some View {
        DaysFace(entry: entry, family: family, full: mode == .fullColor)
            .containerBackground(for: .widget) {
                entry.look == .pass ? Base.paper : entry.summary.map { Color(hex: $0.colors.pink) } ?? Base.pink
            }
    }
}

/// 中身。大きさと色の出し方を外から渡す（CI で画像にして見るため。ios/WidgetShots/）
struct DaysFace: View {
    let entry: DaysEntry
    let family: WidgetFamily
    let full: Bool   // ふつうの色で出すか（ホーム画面のアイコンを色つき・クリアにしていると false）

    private var day: WidgetStore.Day { entry.summary?.day(entry.date) ?? WidgetStore.Day() }

    var body: some View {
        switch family {
        case .accessoryCircular: circle
        case .accessoryRectangular: line
        default:
            if let summary = entry.summary {
                // 字と余白は、ウィジェットの高さ（機種で 148〜170）に合わせる
                GeometryReader { geo in
                    let k = geo.size.height / 170
                    if entry.look == .pass { PassFace(summary: summary, day: day, medium: family == .systemMedium, full: full, k: k) } else { photo(summary, k) }
                }
            } else {
                EmptyNote(text: "widget.empty", color: full ? Base.navy : .white)
            }
        }
    }

    // ロック画面：iPhone が1色にする。字だけ
    private var circle: some View {
        ZStack {
            AccessoryWidgetBackground()
            Text(day.n.map { String($0) } ?? "–").font(.anton(24)).lineLimit(1).minimumScaleFactor(0.5).padding(.horizontal, 7)
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(day.say ?? "")
    }

    private var line: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let n = day.n {
                Digits(text: String(n), size: 26).padding(.bottom, 4).accessibilityLabel(day.say ?? String(n))
            }
            if let next = day.next, let left = day.left {
                Text(next).font(.system(size: 13, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8)
                Text(left).font(.system(size: 13, weight: .semibold)).lineLimit(1)
            }
            if entry.summary == nil { Text("widget.empty").font(.system(size: 12)).minimumScaleFactor(0.8) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    /// HOME の写真に、数字だけをのせる。写真は字のうしろに敷く（字の大きさで写真の枠が変わらないように）
    private func photo(_ summary: WidgetStore.Summary, _ k: CGFloat) -> some View {
        let medium = family == .systemMedium
        // 写真があれば白い字、なければテーマの色の地に紺の字
        let ink = summary.back != nil || !full ? Color.white : Color(hex: summary.colors.navy)
        return HStack(alignment: .bottom, spacing: 12) {
            if let n = day.n {
                Digits(text: String(n), size: (medium ? 72 : 58) * k).layoutPriority(1).accessibilityLabel(day.say ?? String(n))
            }
            Spacer(minLength: 0)
            if medium, let next = day.next, let left = day.left {
                VStack(alignment: .trailing, spacing: 2) { Text(next).lineLimit(2); Text(left).lineLimit(1) }
                    .font(.system(size: 14 * k, weight: .bold)).multilineTextAlignment(.trailing).minimumScaleFactor(0.8)
            }
        }
        .foregroundStyle(ink)
        .padding(17 * k)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
        .background {
            if let back = summary.back { CutPhoto(file: back, focus: entry.focus, shade: true, blank: Color(hex: summary.colors.navy)) }
        }
    }
}

/// 搭乗券：紺の帯に名前、日数と離陸の日（付き合った日）。中は、切り取り線の右に次の記念日
struct PassFace: View {
    let summary: WidgetStore.Summary
    let day: WidgetStore.Day
    let medium: Bool
    let full: Bool
    let k: CGFloat   // 高さ 170 のときを 1 とした大きさ

    private var navy: Color { Color(hex: summary.colors.navy) }
    private var pink: Color { Color(hex: summary.colors.pink) }
    private var ink: Color { full ? navy : .white }
    private var takeoff: String? { summary.start?.replacingOccurrences(of: "-", with: ".") }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 6 * k) {
                Text(verbatim: "PARATRAIL")
                Spacer(minLength: 0)
                if medium { Text(verbatim: "BOARDING PASS") }
                Image(systemName: "airplane").font(.system(size: 10 * k))
            }
            .font(.anton(12 * k)).tracking(0.8 * k).lineLimit(1)
            .foregroundStyle(full ? pink : .white)
            .padding(.horizontal, 16 * k).frame(height: 32 * k)
            .background(full ? navy : Color.white.opacity(0.18))
            .accessibilityHidden(true)
            HStack(spacing: 0) {
                together.frame(maxWidth: .infinity, alignment: .leading)
                if medium, day.next != nil {
                    Dashes(vertical: true, color: full ? pink : .white.opacity(0.5)).padding(.trailing, 16 * k)
                    stop.frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .padding(.horizontal, 16 * k).padding(.top, 13 * k).padding(.bottom, 14 * k)
            .frame(maxHeight: .infinity)
        }
        .foregroundStyle(ink)
        .background(full ? Base.paper : .clear)
    }

    private func label(_ text: String) -> some View {
        Digits(text: text, size: 10 * k).tracking(0.5 * k).opacity(0.6).accessibilityHidden(true)
    }

    private var together: some View {
        VStack(alignment: .leading, spacing: 0) {
            label("DAYS TOGETHER")
            if let n = day.n {
                Digits(text: String(n), size: 58 * k).padding(.top, 7 * k).accessibilityLabel(day.say ?? String(n))
            }
            Spacer(minLength: 0)
            if let takeoff {
                if !medium { Dashes(vertical: false, color: full ? pink : .white.opacity(0.5)).padding(.bottom, 10 * k) }
                HStack(alignment: .bottom, spacing: 5 * k) { label("TAKEOFF"); Digits(text: takeoff, size: 13 * k) }
            }
        }
    }

    private var stop: some View {
        VStack(alignment: .leading, spacing: 0) {
            label("NEXT STOP")
            Text(day.what ?? day.next ?? "").font(.system(size: 16 * k, weight: .bold)).lineLimit(2).minimumScaleFactor(0.7).padding(.top, 5 * k)
            Text(day.left ?? "").font(.system(size: 22 * k, weight: .heavy)).lineLimit(1).minimumScaleFactor(0.6)
            Spacer(minLength: 0)
            if let on = day.on { Digits(text: on, size: 13 * k) }
        }
    }
}

/// 切り取り線
struct Dashes: View {
    let vertical: Bool
    let color: Color
    var body: some View {
        GeometryReader { geo in
            Path { p in
                p.move(to: .zero)
                p.addLine(to: vertical ? CGPoint(x: 0, y: geo.size.height) : CGPoint(x: geo.size.width, y: 0))
            }
            .stroke(color, style: StrokeStyle(lineWidth: 1.5, dash: [5, 4]))
        }
        .frame(width: vertical ? 1.5 : nil, height: vertical ? nil : 1.5)
        .accessibilityHidden(true)
    }
}
