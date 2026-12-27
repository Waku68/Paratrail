import Foundation

/// 日付の計算。端末の暦が和暦などでも、西暦で数える
enum Clock {
    static var calendar: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = .current
        return c
    }

    /// "yyyy-MM-dd"（端末の時間で）
    static func key(_ date: Date) -> String {
        let d = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", d.year ?? 0, d.month ?? 0, d.day ?? 0)
    }

    /// 1970-01-01 からの日数（時差や夏時間でずれないように、日付だけで数える）
    static func number(_ key: String) -> Int? {
        let p = key.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return nil }
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(secondsFromGMT: 0)!
        guard let date = utc.date(from: DateComponents(year: p[0], month: p[1], day: p[2])) else { return nil }
        return Int((date.timeIntervalSince1970 / 86400).rounded(.down))
    }

    /// これから来る 0 時と、写真が入れかわる時刻（hours に入れたもの）を、早い順に count 個
    static func next(_ hours: [Int], after now: Date, count: Int) -> [Date] {
        let cal = calendar
        var out: [Date] = []
        for add in 0...count {
            guard let day = cal.date(byAdding: .day, value: add, to: cal.startOfDay(for: now)) else { continue }
            for h in hours {
                if let at = h == 0 ? cal.startOfDay(for: day) : cal.date(bySettingHour: h, minute: 0, second: 0, of: day), at > now { out.append(at) }
            }
        }
        return Array(out.sorted().prefix(count))
    }
}

extension WidgetStore.Summary {
    /// その日の分。400 日より長くアプリを開いていないときは、日数だけを数える
    func day(_ date: Date) -> WidgetStore.Day {
        let key = Clock.key(date)
        if let d = days[key] { return d }
        guard let start, let a = Clock.number(start), let b = Clock.number(key) else { return WidgetStore.Day() }
        return WidgetStore.Day(n: b - a)
    }

    /// ランダムの写真を count 枚まで（except は、もう出しているもの）。毎朝 5 時に、次の組になる
    static let changeHour = 5
    func randomPhotos(_ date: Date, count: Int, except: Set<String>) -> [WidgetStore.Photo] {
        let pool = random.filter { !except.contains($0.file) }
        guard count > 0, !pool.isEmpty, let n = Clock.number(Clock.key(date.addingTimeInterval(-Double(Self.changeHour) * 3600))) else { return [] }
        return (0..<min(count, pool.count)).map { pool[(((n * count + $0) % pool.count) + pool.count) % pool.count] }
    }
}
