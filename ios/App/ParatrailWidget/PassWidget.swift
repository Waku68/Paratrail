import SwiftUI
import WidgetKit

/// えらぶものがないので、設定（App Intents）なし
struct PassProvider: TimelineProvider {
    func placeholder(in context: Context) -> DaysEntry { DaysEntry(date: Date(), summary: WidgetStore.load()) }

    func getSnapshot(in context: Context, completion: @escaping (DaysEntry) -> Void) { completion(placeholder(in: context)) }

    /// 日数と同じく、0 時ごとに区切る
    func getTimeline(in context: Context, completion: @escaping (Timeline<DaysEntry>) -> Void) {
        let summary = WidgetStore.load(), now = Date()
        let dates = [now] + Clock.next([0], after: now, count: 3)
        completion(Timeline(entries: dates.map { DaysEntry(date: $0, summary: summary) }, policy: .atEnd))
    }
}

/// 搭乗券（小・中）。日数・離陸の日・次の記念日
struct PassWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Pass", provider: PassProvider()) { PassView(entry: $0) }
            .configurationDisplayName("widget.pass.name")
            .description("widget.pass.about")
            .supportedFamilies([.systemSmall, .systemMedium])
            .contentMarginsDisabled()
    }
}

struct PassView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode
    let entry: DaysEntry
    var body: some View {
        PassFace(entry: entry, family: family, full: mode == .fullColor)
            .containerBackground(for: .widget) { Base.paper }
    }
}

/// 中身（DaysFace と同じく、大きさと色の出し方を外から渡す）
struct PassFace: View {
    let entry: DaysEntry
    let family: WidgetFamily
    let full: Bool

    var body: some View {
        if let summary = entry.summary {
            GeometryReader { geo in
                PassCard(summary: summary, day: summary.day(entry.date), medium: family == .systemMedium, full: full, k: geo.size.height / 170)
            }
        } else {
            EmptyNote(text: "widget.empty", color: full ? Base.navy : .white)
        }
    }
}

/// 紺の帯に名前、日数と離陸の日（付き合った日）。中は、切り取り線の右に次の記念日
struct PassCard: View {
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
