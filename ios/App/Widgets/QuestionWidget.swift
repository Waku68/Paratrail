import WidgetKit
import SwiftUI

/// 今日の質問のウィジェット：VALUES の「今日の質問」（www/js/question.js）と、ふたりが答えたか。タップで VALUES を開く。
/// 答えたかは、アプリが最後にまとめを書いたときのもの（相手が答えても、アプリを開くまでは変わらない）。
struct QuestionEntry: TimelineEntry {
    let date: Date
    let palette: Palette
    let tag: String
    let question: String
    let me: (name: String, done: Bool, word: String)?
    let partner: (name: String, done: Bool, word: String)?
    let message: String?
}

struct QuestionProvider: TimelineProvider {
    func placeholder(in context: Context) -> QuestionEntry { sample() }

    func getSnapshot(in context: Context, completion: @escaping (QuestionEntry) -> Void) {
        let e = entry(Date())
        completion(context.isPreview && e.message != nil ? sample() : e)
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<QuestionEntry>) -> Void) {
        completion(Timeline(entries: Shelf.moments(Date()).map(entry), policy: .atEnd))
    }

    private func sample() -> QuestionEntry {
        QuestionEntry(date: Date(), palette: Palette(nil), tag: String(localized: "今日の質問"), question: "…", me: nil, partner: nil, message: nil)
    }

    private func entry(_ date: Date) -> QuestionEntry {
        let s = WidgetShelf.load()
        let palette = Palette(s?.theme)
        guard let s, s.state == "ok", let q = s.questions?.first(where: { $0.d == Shelf.key(date) }) else {
            return QuestionEntry(date: date, palette: palette, tag: "", question: "", me: nil, partner: nil, message: Shelf.noData(s))
        }
        let t = s.text ?? [:]
        let word = { (done: Bool) in done ? (t["answered"] ?? "✓") : (t["notYet"] ?? "…") }
        return QuestionEntry(date: date, palette: palette, tag: t["question"] ?? "", question: q.text,
                             me: (t["me"] ?? "", q.me ?? false, word(q.me ?? false)),
                             partner: (t["partner"] ?? "", q.partner ?? false, word(q.partner ?? false)),
                             message: nil)
    }
}

struct QuestionWidgetView: View {
    let entry: QuestionEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        if let message = entry.message {
            MessageView(text: message, palette: entry.palette).widgetURL(URL(string: "paratrail://values"))
        } else {
            let small = family == .systemSmall
            VStack(alignment: .leading, spacing: 8) {
                Text(entry.tag)
                    .font(.system(size: 10, weight: .heavy))
                    .tracking(1)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3)
                    .background(entry.palette.navy, in: RoundedRectangle(cornerRadius: 3))
                    .foregroundStyle(entry.palette.pink)
                Text(entry.question)
                    .font(.system(size: small ? 15 : 19, weight: .heavy))
                    .foregroundStyle(entry.palette.navy)
                    .lineLimit(small ? 5 : 3)
                    .minimumScaleFactor(0.6)
                Spacer(minLength: 0)
                HStack(spacing: small ? 8 : 14) {
                    if let me = entry.me { mark(me, small) }
                    if let partner = entry.partner { mark(partner, small) }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .padding(14)
            .containerBackground(for: .widget) { entry.palette.paper }
            .widgetURL(URL(string: "paratrail://values"))
        }
    }

    private func mark(_ m: (name: String, done: Bool, word: String), _ small: Bool) -> some View {
        HStack(spacing: 3) {
            Image(systemName: m.done ? "checkmark.circle.fill" : "circle.dashed")
                .foregroundStyle(m.done ? entry.palette.accent : entry.palette.navy.opacity(0.5))
            Text(small ? m.name : "\(m.name) \(m.word)")
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
        .font(.system(size: 11, weight: .bold))
        .foregroundStyle(entry.palette.navy)
    }
}

struct QuestionWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "paratrail.question", provider: QuestionProvider()) { entry in
            QuestionWidgetView(entry: entry)
        }
        .configurationDisplayName("今日の質問")
        .description("ふたりの今日の質問と、答えたかどうかを出します。")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}
