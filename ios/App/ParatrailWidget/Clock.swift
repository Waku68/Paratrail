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

    /// これから来る時刻（hours に入れたもの。0 は 0 時）を、早い順に count 個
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
        return WidgetStore.Day(n: b - a + (fromOne == true && b >= a ? 1 : 0))
    }

    /// ランダムの写真を count 枚まで（except は、もう出しているもの）。turn が1つ進むと、次の組になる（PhotoTurn）。
    /// ひと回りするまで同じ写真は出さず、回るたびに組み合わせを変える
    func randomPhotos(_ turn: Int, count: Int, except: Set<String>) -> [WidgetStore.Photo] {
        let pool = random.filter { !except.contains($0.file) }
        guard count > 0, !pool.isEmpty else { return [] }
        let turn = max(0, turn), sets = pool.count / count
        // 3組に分けられないほど少ないときは、ずらしていくだけ
        if sets < 3 { return (0..<min(count, pool.count)).map { pool[(turn * count + $0) % pool.count] } }
        let round = turn / sets
        func group(_ round: Int, _ i: Int) -> [WidgetStore.Photo] {
            var dice = Dice(state: UInt64(max(0, round)))
            return Array(pool.shuffled(using: &dice).dropFirst(i * count).prefix(count))
        }
        // 前の回りの最後と同じ顔ぶれで始まるときは、1組目と2組目を入れかえる
        let again = Set(group(round, 0).map(\.file)) == Set(group(round - 1, sets - 1).map(\.file))
        let i = turn % sets
        return group(round, again && i < 2 ? 1 - i : i)
    }
}

/// ランダムの写真が入れかわる区切り：30 分ごとと、アプリを開いたとき（WidgetsPlugin の turn が数を進める）
enum PhotoTurn {
    static let every: TimeInterval = 1800

    static func number(_ date: Date, opened: Int) -> Int { Int((date.timeIntervalSince1970 / every).rounded(.down)) + opened }

    /// いまと、これから来る区切りを count 個。日数が変わる 0 時も入れる（30 分の区切りとずれる時差の国のため）
    static func dates(after now: Date, count: Int) -> [Date] {
        let first = (now.timeIntervalSince1970 / every).rounded(.down) + 1
        let turns = (0..<count).map { Date(timeIntervalSince1970: (first + Double($0)) * every) }
        let midnight = Clock.next([0], after: now, count: 1).filter { $0 < turns.last ?? now }
        return [now] + Set(turns + midnight).sorted()
    }
}

/// 同じ state からは、いつも同じ並びになる乱数（SplitMix64）。描きなおしても、写真が変わらないように
private struct Dice: RandomNumberGenerator {
    var state: UInt64
    mutating func next() -> UInt64 {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }
}
